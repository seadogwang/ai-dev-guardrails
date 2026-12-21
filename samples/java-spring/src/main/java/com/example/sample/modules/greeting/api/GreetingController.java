package com.example.sample.modules.greeting.api;

import com.example.sample.modules.greeting.application.GreetingService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/greetings")
public class GreetingController {

    private final GreetingService greetingService;

    public GreetingController(GreetingService greetingService) {
        this.greetingService = greetingService;
    }

    @GetMapping
    public GreetingResponse greeting(@RequestParam(defaultValue = "world") String name) {
        return new GreetingResponse(greetingService.greet(name));
    }

    public record GreetingResponse(String message) {
    }
}
