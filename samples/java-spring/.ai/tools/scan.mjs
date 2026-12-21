import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { git,hash,readJson,exceptions,waive,repository,insideRoot,isTestPath } from './lib.mjs';

// A finding says what a line looks like and where it is. It never carries the matched text, so a
// report cannot leak the very credential it reports.
const KEY='[A-Za-z0-9_.-]*(?:password|passwd|passphrase|pwd|secret|token|credential|(?:api|access|private|secret|signing|encryption|token)[-._]key)s?';
// A value that names a secret instead of holding one: an injected reference, a mask or an obvious stand-in.
const PLACEHOLDER=/^(?:ENC\(.*|\$\{.*|\$\w+|%[A-Z_][A-Z0-9_]*%|@[A-Za-z][\w.-]*@?|\{\{.*|%%.*%%|<[^>]*>|\[[^\]]*\]?|\*+|[xX]{3,}|\.{3,}|changeme|change-me|change_me|todo|tbd|fixme|none|null|nil|empty|example|placeholder|sample|dummy|fake|synthetic|test|testing|password|passwd|secret|true|false|0+|your[-_].*)$/i;
const CONFIG_FILE=/\.(?:ya?ml|properties|env|json|xml|conf|cfg|ini|toml|sh|bash|zsh|ps1|bat|cmd)$/i;
const MESSAGE_BUNDLE=/(?:^|\/)messages?[\w-]*\.(?:properties|ya?ml|json)$|(?:^|\/)(?:i18n|locales?|lang|translations?)(?:\/|$)/i;
const TEXT_FILE=/\.(?:java|kt|kts|groovy|scala|js|jsx|ts|tsx|mjs|cjs|py|go|rs|cs|cpp|cc|c|h|hpp|rb|php|swift|dart|xml|sql|json|ya?ml|properties|toml|ini|conf|cfg|env|sh|bash|zsh|ps1|bat|cmd|md|pem|crt|cer|gradle|tf)$|(?:^|\/)(?:\.env(?:\.[^/]*)?|Dockerfile|Makefile|Jenkinsfile|Rakefile|Gemfile|Procfile)$/i;
// [rule, severity, description, where?, pattern, how to pick the value?, only when no other secret matched?]
const RULES=[
  ['SECRET-PRIVATE-KEY','blocking','Private key material',null,/-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP |PUTTY )?PRIVATE KEY(?: BLOCK)?-----/],
  ['SECRET-CLOUD-KEY','blocking','Cloud access key id',null,/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bLTAI[0-9A-Za-z]{12,30}\b/],
  ['SECRET-TOKEN','blocking','Known credential token format',null,/\b(?:gh[pousr]_[A-Za-z0-9]{36,251}|github_pat_[A-Za-z0-9_]{22,251}|glpat-[A-Za-z0-9_-]{20,}|(?:sk|rk)_live_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|ya29\.[0-9A-Za-z_-]{20,}|sk-(?:ant-|or-|proj-)?[A-Za-z0-9_-]{32,})/],
  ['SECRET-JDBC-PASSWORD','blocking','JDBC URL with an embedded password',null,/jdbc:[^\s"']*[?&;]password=([^\s&;"']+)/i,1],
  ['SECRET-URL-CREDENTIAL','blocking','URL with an embedded password',null,/\b[a-z][a-z0-9+.-]*:\/\/[^\s:\/@"']*?:([^\s@\/"']+)@/i,1],
  ['SECRET-ASSIGNMENT','blocking','Quoted literal assigned to a secret-named key',null,new RegExp(`\\b${KEY}\\s*[:=]\\s*["']([^"'\\s]{12,})["']`,'i'),1],
  ['SECRET-CONFIG-VALUE','blocking','Configuration key holds a literal value instead of an injected reference','config',new RegExp(`(?:^|[\\s"'{,])(${KEY})["']?\\s*[:=]\\s*(?:"([^"]*)"|'([^']*)'|([^\\s,;"'\\]}#]+))(?=[\\s,}\\]]|$)|(?:name|key|id)="(${KEY})"\\s*(?:value|default-value)="([^"]*)"|(?:name|key|id)="(${KEY})"\\s*>\\s*([^<\\s]{6,})\\s*<`,'i'),m=>m[2]??m[3]??m[4]??m[6]??m[8],true],
  ['TOKEN-JWT','review','Signed web token in source',null,/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/],
  ['LOG-PRINT','review','Console or stack printing instead of a logger',null,/\bprintStackTrace\s*\(|\bSystem\.(?:out|err)\.print/],
  ['LOG-MESSAGE','review','Only the exception message is logged; type and stack trace are lost',null,/(?:log(?:ger)?\.(?:error|warn|info|debug)|console\.(?:log|error|warn)).*(?:getMessage\s*\(|getLocalizedMessage\s*\(|\.message\b)/],
  ['EMPTY-CATCH','review','Empty catch block swallows the failure',null,/catch\s*\([^)]*\)\s*\{\s*\}/],
  ['SQL-DYNAMIC','review','Text substitution in SQL can carry user input','sql',/\$\{[^}]+\}/],
  ['TEST-DISABLED','review','A test is skipped or disabled','test',/@(?:[\w.]+\.)?(?:Disabled|Ignore)\b|\b(?:describe|it|test|context)\.(?:skip|todo|skipIf)\s*\(|\b(?:xdescribe|xit|xtest|xcontext)\s*\(|\btest\.fixme\s*\(|\bthis\.skip\s*\(|@pytest\.mark\.skip\b|@unittest\.skip\b|@skip(?:If|Unless)?\b|\bpytest\.skip\s*\(|\bt\.Skip\s*\(|#\[ignore\]|\[Ignore\b|\bSkip\s*=\s*"[^"]*"|\benabled\s*=\s*false\b/],
  ['TEST-FOCUS','review','Focused test: the rest of the suite is not run','test',/\b(?:describe|it|test|context)\.only\s*\(|\b(?:iit|ddescribe|fit|fdescribe)\s*\(/],
  ['TEST-EMPTY','review','Tautological assertion cannot fail','test',/\bassert(?:True)?\s*\(\s*(?:true|True)\s*\)|\bassertFalse\s*\(\s*(?:false|False)\s*\)|\bassert(?:Equals)?\s*\(\s*(\w+)\s*,\s*\1\s*\)|\bexpect\s*\(\s*(?:true|1)\s*\)\s*\.\s*to(?:Be|Equal|StrictEqual|toBeTruthy)\s*\(\s*(?:(?:true|1)\s*)?\)|\bexpect\.assertions\s*\(\s*0\s*\)|^\s*assert\s+True\s*$|\bself\.assertTrue\s*\(\s*True\s*\)|\bAssert\.True\s*\(\s*true\s*\)/],
  // Code normalization. A code value (event name, status, type, channel) must be normalised in exactly one
  // place; every other conversion point is a second definition of what the value means. Strengths are the
  // user's decision, and they are three, not two: a SQL case function is `info` — reported in every mode and
  // never a reason to stop, because search matching and expression indexes are legitimate; a case conversion
  // or a case-insensitive comparison is `review` — the hooks run strict, so it stops a commit and passes
  // only through an exact, human-approved exception that states why; a new database routine and a missing
  // value turned into an empty string are `blocking`. `code` rules read code files only (prose may quote the
  // bad pattern), skip test paths, and do not report a conversion inside the declared contract library.
  ['CODE-CASE-CONVERSION','review','Case conversion of a code value outside the normalisation point','code',/\.(?:to(?:Upper|Lower)Case)\s*\(|\b[\w$]+\s*::\s*to(?:Upper|Lower)Case\b/],
  ['CODE-CASE-INSENSITIVE','review','Case-insensitive comparison hides values that do not agree','code',/\.equalsIgnoreCase\s*\(/],
  ['CODE-SQL-CASE-FUNCTION','info','Case function in SQL: the database is normalising a code column','code',/(?<![\w.])(?:lower|upper|initcap)\s*\(|(?<!\w)ilike\b/i],
  ['CODE-DB-ROUTINE','blocking','New trigger, function or procedure','code',/\bcreate\s+(?:or\s+replace\s+)?(?:constraint\s+)?(?:trigger|function|procedure)\b/i],
  ['CODE-MISSING-TO-EMPTY','blocking','A missing value is turned into an empty string instead of being rejected','code',/\.asText\(\s*""\s*\)/]
];
// Source and query files the code rules read. Documentation and data files may quote a pattern; that is not a conversion point.
const CODE_FILE=/\.(?:java|kt|kts|groovy|scala|js|jsx|ts|tsx|mjs|cjs|py|go|rs|cs|cpp|cc|c|h|hpp|rb|php|swift|dart|xml|sql)$/i;
const WHERE={
  config:file=>CONFIG_FILE.test(file)&&!MESSAGE_BUNDLE.test(file),
  sql:file=>/\.(?:xml|sql)$/i.test(file),
  code:file=>CODE_FILE.test(file)&&!isTestPath(file),
  test:isTestPath
};
// Files that are private by nature, whatever their content.
const FORBIDDEN_FILE=/(?:^|\/)\.env(?:\.(?!(?:example|sample|template|dist|defaults?)$)[^/]*)?$|(?:^|\/)(?:\.netrc|_netrc|\.pgpass|\.htpasswd|\.git-credentials|\.auth|\.docker\/config\.json|\.aws\/credentials|\.kube\/config|id_(?:rsa|dsa|ecdsa|ed25519))$|(?:^|\/)\.(?:ssh|gnupg)(?:$|\/)|(?:^|\/)\.?secrets?\.(?:json|ya?ml|properties|env|ini|conf|cfg)$|(?:^|\/)credentials\.json$|\.(?:p12|pfx|jks|keystore|kdbx|keychain|ppk)$/i;
// Local output, runtime state and credential-bearing tool configuration: not necessarily wrong, but never invisible.
const ARTIFACT_FILE=/\.(?:log|pid|hprof|stackdump|dmp|swp|swo|orig|rej|bak|tmp|temp|class|pyc|pyo|iml|exec|lcov|tar|tgz|zip|7z|rar|gz|bz2|xz|jar|war|ear|dll|so|dylib|exe|o|sqlite3?)$|~$|(?:^|\/)(?:dump\.rdb|\.DS_Store|Thumbs\.db|desktop\.ini|\.idea\/workspace\.xml|\.npmrc|\.yarnrc(?:\.yml)?|\.pypirc|\.gitconfig|\.m2\/settings\.xml)$|(?:^|\/)(?:node_modules|__pycache__|coverage|\.pytest_cache|\.mypy_cache|\.gradle|\.next|\.nuxt|\.turbo|\.parcel-cache|\.tox|\.venv|venv)\//i;
const finding=(rule,severity,file,line,basis,message)=>({rule,severity,file,line,message,fingerprint:hash(`${rule}\0${file}\0${basis}`),status:'candidate'});

// A rule that reads a code construct rather than a value: it is matched against the text with comments
// and string literals blanked, so a quoted example or a commented-out block is not read as code. Secret
// rules keep the raw line: a credential lives inside a string.
const CODE_CONSTRUCT=new Set(['EMPTY-CATCH']);
export function candidates(text,file,lines=null,contractPrefixes=[],removed=[]) {
  const output=[],inContract=contractPrefixes.some(p=>file.startsWith(p));
  const blanked=CODE_FILE.test(file)?blank(text,blankKind(file)).split(/\r?\n/):null;
  text.split(/\r?\n/).forEach((line,index)=>{
    if(lines&&!lines.has(index+1)) return;
    let secret=false;
    for(const [rule,severity,message,where,re,pick,last] of RULES) {
      if(where&&!WHERE[where](file))continue;
      // The contract library is the one place a conversion belongs; the two case rules do not fire inside it.
      if(where==='code'&&inContract&&(rule==='CODE-CASE-CONVERSION'||rule==='CODE-CASE-INSENSITIVE'))continue;
      const m=re.exec(CODE_CONSTRUCT.has(rule)&&blanked?blanked[index]??'':line);
      if(!m)continue;
      if(pick){const v=typeof pick==='function'?pick(m):m[pick];if(v===undefined||PLACEHOLDER.test(v)||(where==='config'&&(v.length<6||/^(?:true|false)$/i.test(v)||/^v?\d+(?:\.[\w-]+)+$/.test(v))))continue;}
      if(last&&secret)continue;
      // `last` means "only when no secret matched this line". The flag belongs to secret rules alone: a
      // blocking rule from another family on the same line must not hide a secret-named key.
      if(rule.startsWith('SECRET')&&severity==='blocking')secret=true;
      output.push({rule,severity,file,line:index+1,message,fingerprint:hash(`${rule}\0${file}\0${line.trim()}`),status:'candidate'});
    }
  });
  // A byte-order mark breaks javac, shell shebangs and Java properties loaders. Only a change that
  // touches the first line introduces one, so an untouched legacy file is not reported again.
  if((lines===null||lines.has(1))&&text.charCodeAt(0)===0xFEFF&&TEXT_FILE.test(file)&&!/\.(?:md|ps1)$/i.test(file))output.push(finding('TEXT-BOM','blocking',file,1,text.split(/\r?\n/)[0].trim(),'UTF-8 byte-order mark at the start of a source or configuration file'));
  // Constructs that span lines, SQL statement hints, and guards the change removed. A line rule cannot
  // see any of these; each one is scoped to the lines the change touched, exactly as the line rules are.
  output.push(...wholeTextFindings(text,file,lines,output,removed));
  return output;
}
function addedLines(diff) {
  const lines=new Set();let n=0,parents=1;
  for(const line of diff.split('\n')) {
    // A hunk header may end with the enclosing section name, so it is not anchored at the end of the line.
    const m=/^(@+) .* \+(\d+)(?:,\d+)? @+/.exec(line),width=m?m[1].length-1:1;
    if(m) { n=Number(m[2]); parents=width; continue; }
    // A combined diff (merge commit) carries one column per parent; a line belongs to the result unless every column removes it.
    if(/^(?:diff |index |mode |new file|deleted file|similarity |rename |copy |Binary |--- |\+\+\+ |\\\\ )/.test(line))continue;
    const columns=line.slice(0,parents);
    if(!columns||columns==='-'.repeat(parents))continue;
    if(columns==='+'.repeat(parents))lines.add(n);
    n++;
  }
  return lines;
}
// One batch call gives the size of every index or commit blob, so an oversized file is reported without being read.
// Removed lines, with their line number on the old side. A guard that a change deletes is invisible to a
// scan of added lines, so it is read here. A combined (merge) diff carries one column per parent and is
// not judged: which side removed a line is not decidable from the header alone.
function removedLines(diff) {
  if (/^@@@/m.test(diff)) return [];
  const out=[];let n=0;
  for(const line of diff.split('\n')) {
    const header=/^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(line);
    if(header) { n=Number(header[1]); continue; }
    if(/^(?:diff |index |mode |new file|deleted file|similarity |rename |copy |Binary |--- |\+\+\+ |\\\\ )/.test(line))continue;
    if(line.startsWith('-')) { out.push({line:n,text:line.slice(1)}); n++; continue; }
    if(line.startsWith('+'))continue;
    if(line.startsWith(' ')) { n++; continue; }
  }
  return out;
}
// Comments and string literals are blanked before a construct is matched across lines, so a quoted
// example or a commented-out block is not read as code. Blanking keeps length and newlines, so an
// offset in the blanked text is the same offset in the source.
function blank(text,kind) {
  const out=text.split(''),n=text.length;
  const wipe=(from,to)=>{ for(let i=from;i<to&&i<n;i++) if(out[i]!=='\n') out[i]=' '; };
  let i=0;
  while(i<n) {
    const two=text.slice(i,i+2);
    if((kind==='code'&&two==='//')||(kind==='sql'&&two==='--')) { const end=text.indexOf('\n',i); const stop=end<0?n:end; wipe(i,stop); i=stop; continue; }
    if(two==='/*') { const end=text.indexOf('*/',i+2); const stop=end<0?n:end+2; wipe(i,stop); i=stop; continue; }
    if(kind==='xml'&&text.startsWith('<!--',i)) { const end=text.indexOf('-->',i+4); const stop=end<0?n:end+3; wipe(i,stop); i=stop; continue; }
    if(kind==='sql'&&text.startsWith('$$',i)) { const end=text.indexOf('$$',i+2); const stop=end<0?n:end+2; wipe(i,stop); i=stop; continue; }
    const c=text[i];
    if(c==='"'||c==="'"||(kind==='code'&&c==='`')) {
      let j=i+1;
      while(j<n) { if(text[j]==='\\') { j+=2; continue; } if(text[j]===c) { j++; break; } if(text[j]==='\n'&&c!=='`') break; j++; }
      wipe(i+1,Math.min(j,n));
      i=j; continue;
    }
    i++;
  }
  return out.join('');
}
const blankKind=file=>/\.sql$/i.test(file)?'sql':/\.xml$/i.test(file)?'xml':'code';
function lineAt(text) {
  const starts=[0];
  for(let i=0;i<text.length;i++) if(text[i]==='\n') starts.push(i+1);
  return offset=>{ let lo=0,hi=starts.length-1; while(lo<hi) { const mid=(lo+hi+1)>>1; if(starts[mid]<=offset) lo=mid; else hi=mid-1; } return lo+1; };
}
// The first line of a span the change actually added, or null when the change did not touch it.
function addedIn(spanStart,spanEnd,lines) {
  if(lines===null) return spanStart;
  for(let n=spanStart;n<=spanEnd;n++) if(lines.has(n)) return n;
  return null;
}
// True when some WHERE clause keeps a real condition; a bare `1=1` or `true` is not one, and a condition
// that lives only inside an optional dynamic tag may be absent at run time. MyBatis' `<where>` tag is a
// WHERE clause of its own. Ported from the battle-tested project checker rather than reinvented.
function hasFilter(text) {
  const clauses=text.replace(/<where\b[^>]*>/gi,' WHERE ').replace(/<\/where>/gi,' ');
  const keyword=/\bWHERE\b/gi;let match;
  while((match=keyword.exec(clauses))!==null) {
    const rest=clauses.slice(keyword.lastIndex);
    const stop=/\b(?:GROUP\s+BY|ORDER\s+BY|LIMIT|OFFSET|HAVING|RETURNING|WINDOW|FOR\s+(?:UPDATE|SHARE))\b|[);]/i.exec(rest);
    const clause=stop?rest.slice(0,stop.index):rest;
    const required=clause.replace(/<(?:if|choose|unless)\b[^>]*>[\s\S]*?<\/(?:if|choose|unless)>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
    if(required&&!/^(?:1\s*=\s*1|true)$/i.test(required)) return true;
  }
  return false;
}
const AGGREGATE=/\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/gi;
// A construct that spans lines: the line rules read one line at a time and cannot see it.
const BLOCK_RULES=[['EMPTY-CATCH','review','Empty catch block swallows the failure',/catch\s*\([^()]*\)\s*\{\s*\}/g]];
// A removed line that normalised or validated a value. Information only: a guard that moved is a
// refactor, and the reviewer, not the scanner, decides which one this is.
const GUARD=/\.\s*(?:trim|strip)\s*\(|\.\s*to(?:Upper|Lower)Case\s*\(|\b[\w$]+\s*::\s*to(?:Upper|Lower)Case\b|\brequireNonNull\s*\(|@(?:Valid|NotNull|NotBlank|NotEmpty)\b|\bLocale\.ROOT\b/;
const COMMENT_LINE=/^\s*(?:\/\/|\*|\/\*|#|--)/;
// SQL statement hints. `.sql` files and MyBatis mapper files only: a Java annotation is not analysed, so
// a query written in an annotation is not judged. Both are `info` — reported, never a reason to stop.
function statementFindings(text,file,lines,already) {
  const out=[],isSql=/\.sql$/i.test(file),isMapper=/\.xml$/i.test(file)&&/<mapper\b/i.test(text);
  if(!isSql&&!isMapper) return out;
  const source=blank(text,isSql?'sql':'xml'),toLine=lineAt(text);
  const push=(rule,severity,from,to,message)=>{
    const start=toLine(from),end=toLine(Math.max(from,to-1));
    const line=addedIn(start,end,lines);
    if(line===null) return;
    if(already.some(f=>f.rule===rule&&f.line>=start&&f.line<=end)) return;
    out.push({rule,severity,file,line,message,fingerprint:hash(`${rule}\0${file}\0${(text.split(/\r?\n/)[line-1]??'').trim()}`),status:'candidate'});
  };
  const judge=(body,from,kind,filterText)=>{
    AGGREGATE.lastIndex=0;let m;
    while((m=AGGREGATE.exec(body))!==null) push('SQL-AGGREGATE','info',from+m.index,from+m.index+1,`Aggregate ${m[1].toUpperCase()}() in a statement: keep it off an unbounded request path, or say why it is safe`);
    if(kind&&filterText!==null&&!hasFilter(filterText)) push('SQL-NO-FILTER','info',from,from+body.length,`${kind.toUpperCase()} without a required WHERE filter: confirm it cannot run as a full-table read or write`);
  };
  if(isSql) {
    let start=0;
    for(let i=0;i<=source.length;i++) {
      if(i!==source.length&&source[i]!==';') continue;
      const body=source.slice(start,i);
      const kind=/^\s*(select|update|delete)\b/i.exec(body)?.[1].toLowerCase()??null;
      if(body.trim()) judge(body,start,kind,body);
      start=i+1;
    }
  } else {
    for(const m of source.matchAll(/<(select|update|delete)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
      const from=m.index+m[0].indexOf('>')+1,body=blank(m[2],'sql');
      // An unresolved `<include>` leaves the real statement unknown, so nothing is concluded about its filter.
      judge(body,from,m[1].toLowerCase(),/<include\b/i.test(m[2])?null:m[2]);
    }
  }
  return out;
}
function wholeTextFindings(text,file,lines,already,removed) {
  const out=[];
  if(CODE_FILE.test(file)&&!isTestPath(file)) {
    const source=blank(text,blankKind(file)),toLine=lineAt(text);
    for(const [rule,severity,message,re] of BLOCK_RULES) {
      re.lastIndex=0;let m;
      while((m=re.exec(source))!==null) {
        const start=toLine(m.index),end=toLine(m.index+m[0].length-1);
        if(already.some(f=>f.rule===rule&&f.line>=start&&f.line<=end)) continue;
        const line=addedIn(start,end,lines);
        if(line===null) continue;
        out.push({rule,severity,file,line,message,fingerprint:hash(`${rule}\0${file}\0${(text.split(/\r?\n/)[line-1]??'').trim()}`),status:'candidate'});
      }
    }
  }
  out.push(...statementFindings(text,file,lines,already));
  if(removed.length&&CODE_FILE.test(file)&&!isTestPath(file)) {
    const guards=removed.filter(r=>!COMMENT_LINE.test(r.text)&&GUARD.test(r.text));
    if(guards.length) out.push(finding('CODE-GUARD-REMOVED','info',file,0,guards.map(g=>g.text.trim()).join('\n'),`${guards.length} removed line(s) normalised or validated a value: confirm the guard moved rather than disappeared`));
  }
  return out;
}
function blobSizes(repo,specs) {
  if(!specs.length)return new Map();
  const r=spawnSync('git',['cat-file','--batch-check=%(objectsize)'],{cwd:repo,input:specs.join('\n')+'\n',encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true});
  const out=(r.status===0?r.stdout:'').split('\n').map(s=>s.trim());
  return new Map(specs.map((s,i)=>[s,/^\d+$/.test(out[i]??'')?Number(out[i]):null]));
}
// Only the repository's own ignore rules count: a developer's global excludes must not make the same
// commit pass on one machine and fail on another. The literal /dev/null is understood by Git on every
// platform, unlike Node's os.devNull, which Windows Git cannot open. A Git failure here is reported,
// never read as "nothing is ignored".
function ignoredBy(repo,files) {
  if(!files.length)return new Set();
  const r=spawnSync('git',['check-ignore','--no-index','--stdin','-z'],{cwd:repo,encoding:'utf8',input:files.join('\0')+'\0',maxBuffer:16*1024*1024,windowsHide:true,env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}});
  // Exit 1 means no path is ignored; anything else that is not 0 is a real failure.
  if(r.error||r.status===null||(r.status!==0&&r.status!==1))throw Error(`Ignore rules could not be evaluated: ${(r.stderr??'').trim().split('\n')[0]||`git exited ${r.status}`}`);
  return new Set((r.stdout??'').split('\0').filter(Boolean));
}
export function scan(root,options={}) {
  // In a workspace the staged/commit content belongs to a child repository, not to the workspace root.
  const repo=options.repo?insideRoot(root,options.repo,'dir'):root;
  if(!repository(repo))throw Error('Target must be its own Git repository root; parent repository will not be scanned');
  const selected=['staged','all','base','commit'].filter(k=>options[k]);
  if(selected.length!==1) throw Error('Select exactly one of --staged, --all, --base or --commit');
  let base=null,commit=null;
  if(options.base) { if(options.base.startsWith('-')) throw Error('Invalid base'); base=git(repo,['rev-parse','--verify',`${options.base}^{commit}`]).trim(); }
  if(options.commit) { if(!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(options.commit)) throw Error('Invalid commit'); commit=git(repo,['rev-parse','--verify',`${options.commit}^{commit}`]).trim(); }
  // A merge commit is judged on its own changes (the combined diff), not on the side it merged in.
  const parents=commit?git(repo,['rev-list','--parents','-n','1',commit]).trim().split(/\s+/).slice(1):[],merge=parents.length>1;
  // --no-renames keeps every entry a status/path pair, so a renamed file is seen as the addition it is for scanning.
  const listArgs=options.all?['ls-files','-z','--cached','--others','--exclude-standard']:options.staged?['diff','--cached','--name-status','-z','--no-renames','--diff-filter=ACMR']:commit?(!parents.length?['diff-tree','--root','--no-commit-id','--name-status','-r','-z','--no-renames',commit]:merge?['diff-tree','--cc','--no-commit-id','--name-status','-r','-z','--no-renames',commit]:['diff','--name-status','-z','--no-renames','--diff-filter=ACMR',...parents,commit]):['diff','--name-status','-z','--no-renames','--diff-filter=ACMR',base];
  const records=git(repo,listArgs).split('\0').filter(Boolean);
  const history=!!(options.staged||commit);
  const files=[],added=new Set();
  if(options.all)files.push(...records);
  else for(let i=0;i<records.length-1;i+=2){files.push(records[i+1]);if(records[i]==='A')added.add(records[i+1]);}
  const policyDir=options.policyDir??'.ai';
  const config=readJson(root,`${policyDir}/scan.json`);
  if(config.schemaVersion!==1||!Array.isArray(config.excludePrefixes)||config.excludePrefixes.some(p=>typeof p!=='string'||!p)||!Array.isArray(config.excludeDirectories)||config.excludeDirectories.some(p=>typeof p!=='string'||!p)||(config.maxBytes!==undefined&&(!Number.isSafeInteger(config.maxBytes)||config.maxBytes<=0))) throw Error('Invalid scan configuration');
  // Where the contract library lives: the one place code values may be normalised. A prefix ends at a
  // directory boundary, so "contract/" never covers "contracts-legacy/". An absent key means "not declared".
  const contractPrefixes=config.codeContractPrefixes??[];
  if(!Array.isArray(contractPrefixes)||contractPrefixes.some(p=>typeof p!=='string'||!p||!/\/$/.test(p)||p.split('/').includes('..'))) throw Error('Invalid scan configuration');
  const maxBytes=config.maxBytes??1048576;
  const blobs=history?files.map(f=>options.staged?`:${f}`:`${commit}:${f}`):null;
  const sizes=blobs?blobSizes(repo,blobs):null;
  const ignored=history||options.base?ignoredBy(repo,[...added]):new Set();
  const findings=[],skipped=[];let scanned=0;
  for(const [index,file] of files.entries()) {
    if(config.excludePrefixes.some(p=>file.startsWith(p))||file.split('/').slice(0,-1).some(p=>config.excludeDirectories.includes(p)))continue;
    // Metadata paths are deliberately literal and redacted output never includes source lines.
    let abs;
    try { abs=insideRoot(repo,path.join(repo,file)); } catch { skipped.push({file,reason:'path outside the repository'});continue; }
    if(FORBIDDEN_FILE.test(file))findings.push(finding('FORBIDDEN-FILE','blocking',file,0,'path','A file that is private by nature was staged'));
    if(ARTIFACT_FILE.test(file))findings.push(finding('ARTIFACT-FILE','review',file,0,'path','Local output, runtime state or credential-bearing tool configuration'));
    if(ignored.has(file))findings.push(finding('IGNORED-FILE','review',file,0,'path','The file was added although a repository ignore rule matches it'));
    let size;
    if(sizes)size=sizes.get(blobs[index]);
    else {try{size=fs.statSync(abs).size;}catch(e){if(e.code==='ENOENT')continue;throw e;}}
    if(size===null){skipped.push({file,reason:'blob unavailable'});continue;}
    if(size>maxBytes){findings.push(finding('LARGE-FILE','review',file,0,'path',`File is larger than the ${maxBytes}-byte scan limit and was not content-scanned`));continue;}
    if(!TEXT_FILE.test(file))continue;
    let text;
    if(history) { text=git(repo,['show',blobs[index]],true); if(text===null){skipped.push({file,reason:'blob unavailable'});continue;} }
    else text=fs.readFileSync(abs,'utf8');
    if(text.includes('\0')){skipped.push({file,reason:'binary'});continue;}
    let lines=null,removed=[];
    if(!options.all) {
      const args=options.staged?['diff','--cached','--no-ext-diff','--no-textconv','--unified=0','--',file]:commit?(!parents.length?['show','--format=','--root','--no-ext-diff','--no-textconv','--unified=0',commit,'--',file]:merge?['diff-tree','--cc','--no-commit-id','-p','--no-ext-diff','--no-textconv','--unified=0',commit,'--',file]:['diff','--no-ext-diff','--no-textconv','--unified=0',...parents,commit,'--',file]):['diff','--no-ext-diff','--no-textconv','--unified=0',base,'--',file];
      const diff=git(repo,args);
      lines=addedLines(diff);
      removed=removedLines(diff);
    }
    scanned++;findings.push(...candidates(text,file,lines,contractPrefixes,removed));
  }
  const list=exceptions(root,policyDir);
  // An exact approved exception waives a candidate. exceptions() has already refused every secret
  // exception that is not declared synthetic material under a test path.
  waive(list,findings);
  // An `info` finding is reported and never decides the result, in any mode: strict promotes `review` to
  // blocking, and leaves `info` as a line in the report.
  return {ok:!skipped.length&&!findings.some(f=>f.status==='candidate'&&f.severity!=='info'&&(f.severity==='blocking'||options.strict)),mode:selected[0],repo:repository(repo)?path.basename(repo):null,scanned,findings,skipped,notice:'Candidates require adjudication. No source lines or secret values are printed; an empty result is not compliance.'};
}
// What a blocked author should do next. Static text only: it never quotes a finding's source line.
export function advice(rule) {
  if(rule.startsWith('SECRET'))return 'Replace the value with an injected reference and rotate anything already exposed. Outside a test path a secret cannot be waived; synthetic test material needs an exact exception marked synthetic and approved by a human.';
  if(rule==='FORBIDDEN-FILE')return 'Take the file out of the commit. Keeping it needs an exact exception approved by a human.';
  if(rule==='TEXT-BOM')return 'Save the file as UTF-8 without a byte-order mark.';
  if(rule==='COMMIT-MESSAGE')return 'Amend the message (git commit --amend, or git rebase -i for pushed commits), or have a human approve an exact exception for this commit.';
  if(rule==='GATE-CHANGE')return 'Split the change: commit the gate files on their own, so the change to the gate is visible as its own line in review.';
  if(rule.startsWith('MIGRATION'))return 'Published migrations are immutable: add a new migration instead. A deliberate exception needs an exact, human-approved record.';
  if(rule==='CODE-CASE-CONVERSION'||rule==='CODE-CASE-INSENSITIVE')return 'Normalise the value once, at the entry point, through the contract library, and compare exactly from there. If this line really must convert, register an exact exception with the reason a reviewer can check; a case conversion passes only through such an exception.';
  if(rule==='CODE-SQL-CASE-FUNCTION')return 'Information only; it does not stop the commit. Normalise the parameter before the query and constrain the column with CHECK, so the comparison is exact. A legitimate use (search matching, an expression index) needs no waiver; say why in the review.';
  if(rule==='CODE-DB-ROUTINE')return 'A trigger, function or procedure is forbidden in a change: keep the logic in application code. An existing one needs a governance record and its own reviewed decision; this rule is not waived by a case-conversion exception.';
  if(rule==='CODE-MISSING-TO-EMPTY')return 'A missing value is missing: reject it at the boundary and record category and raw value. Turning it into an empty string moves the failure somewhere no one is looking.';
  if(rule==='SQL-AGGREGATE')return 'Information only; it does not stop the commit. An aggregate on a request path needs a filter that bounds the rows, or a stated reason why it is safe here.';
  if(rule==='SQL-NO-FILTER')return 'Information only; it does not stop the commit. Confirm the statement cannot run with every dynamic condition empty; if it can, add a required filter or say this is offline statistics.';
  if(rule==='CODE-GUARD-REMOVED')return 'Information only; it does not stop the commit. A removed trim, case conversion, null check or validation annotation is often a move; confirm the guard still exists at its new location.';
  return 'Change the code, or have a human other than the author register an exact exception in .ai/gates/exceptions.json.';
}
export const summaryLine=f=>`${f.rule} ${f.commit?`${f.commit.slice(0,12)} `:''}${f.file?`${f.file}${f.line?`:${f.line}`:''} `:''}${f.subject?`"${f.subject}" `:''}— ${f.message}`;
// Everything a blocked author needs in order to act: the static advice, and the three values an exact
// exception would have to carry. Nothing here quotes a source line.
export const decorate=findings=>findings.map(f=>({...f,advice:advice(f.rule),waiver:{rule:f.rule,object:f.file??f.commit,fingerprint:f.fingerprint}}));

// The gate can only be trusted if changing it is visible. These paths decide what the gate is: its
// rules, its exceptions, the tools and hooks that run them, the pipeline that runs them on the
// server, and the entry points an AI tool reads first.
export const GATE_FILE=/^(?:\.ai\/(?:gates|hooks|tools|ci|shared)\/|\.ai\/(?:verification|scan)\.json$)|(?:^|\/)(?:\.ai\/shared\/|AGENTS\.md|CLAUDE\.md|\.gitlab-ci\.yml|Jenkinsfile|azure-pipelines\.yml)$|(?:^|\/)(?:\.github\/workflows|\.circleci)\/|(?:^|\/)\.kiro\/specs\/[^/]+\/spec\.json$/;
// A change that edits the gate and something else in one commit hides the edit inside the change.
// The gate demands the opposite: gate files travel alone, where a reviewer sees them as one line.
export function gateSelfChange(files) {
  const gate=files.filter(f=>GATE_FILE.test(f)),other=files.filter(f=>!GATE_FILE.test(f));
  if(!gate.length||!other.length)return null;
  return { rule:'GATE-CHANGE', severity:'blocking', file:gate[0], line:0,
    message:`This commit changes ${gate.length} gate file(s) and ${other.length} other file(s); a change to the gate must be a commit of its own`,
    fingerprint:hash(`GATE-CHANGE\0${gate.slice().sort().join('\0')}`), status:'candidate' };
}
