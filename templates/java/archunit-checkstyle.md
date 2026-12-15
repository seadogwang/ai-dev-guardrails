# JAVA08 — ArchUnit 与格式化/静态检查接入模板

为弥补纯正则扫描无法检查复杂依赖拓扑与代码格式的局限，建议在 Java 项目的构建与测试套件中接入以下两项工程守门工具，并登记到 `.ai/verification.json`。

## 1. ArchUnit 架构边界测试（`src/test/java/.../ArchitectureRulesTest.java`）

在 `pom.xml` 引入 `com.tngtech.archunit:archunit-junit5`（测试作用域）后，使用如下测试类固化分层、防循环依赖与命名约束：

```java
package com.example.application;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.library.dependencies.SlicesRuleDefinition;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RestController;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.*;
import static com.tngtech.archunit.library.Architectures.layeredArchitecture;

@AnalyzeClasses(packages = "com.example.application", importOptions = ImportOption.DoNotIncludeTests.class)
public class ArchitectureRulesTest {

  @ArchTest
  static final ArchRule layer_boundaries = layeredArchitecture()
      .consideringOnlyDependenciesInAnyPackage("com.example.application..")
      .layer("Api").definedBy("..api..")
      .layer("Application").definedBy("..application..")
      .layer("Domain").definedBy("..domain..")
      .layer("Infrastructure").definedBy("..infrastructure..")
      .whereLayer("Api").mayNotBeAccessedByAnyLayer()
      .whereLayer("Application").mayOnlyBeAccessedByLayers("Api")
      .whereLayer("Domain").mayOnlyBeAccessedByLayers("Application", "Infrastructure")
      .whereLayer("Infrastructure").mayOnlyBeAccessedByLayers("Application");

  @ArchTest
  static final ArchRule no_cycles_between_modules =
      SlicesRuleDefinition.slices().matching("..modules.(*)..").should().beFreeOfCycles();

  @ArchTest
  static final ArchRule controllers_never_depend_on_mappers =
      noClasses().that().areAnnotatedWith(RestController.class).or().areAnnotatedWith(Controller.class)
          .should().dependOnClassesThat().haveSimpleNameEndingWith("Mapper")
          .orShould().dependOnClassesThat().haveSimpleNameEndingWith("Repository");

  @ArchTest
  static final ArchRule no_lazy_or_field_injection =
      noFields().should().beAnnotatedWith(Lazy.class)
          .andShould().beAnnotatedWith(Autowired.class);
}
```

## 2. Spotless + Checkstyle（Maven 构建期检查）

在 `pom.xml` 中配置 `spotless-maven-plugin`（或 `maven-checkstyle-plugin`），并将校验命令接入 `.ai/verification.json`，使 `ai.mjs verify --run` 与 `pre-push` 自动执行：

```json
{
  "id": "style-and-arch",
  "kind": "build",
  "cwd": ".",
  "executable": "mvn",
  "args": ["-B", "spotless:check", "checkstyle:check"]
}
```

> 说明：仅在项目实际引入对应 Maven 插件或测试依赖后，才将套件登记到 `.ai/verification.json` 并标记为就绪；不要在不存在的构建配置上伪造测试通过。
