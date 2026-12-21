package com.example.sample.modules.greeting.application;

import org.springframework.stereotype.Service;

@Service
public class GreetingService {

    public String greet(String name) {
        String resolved = name == null || name.isBlank() ? "world" : name.strip();
        return "Hello, " + resolved + "!";
    }
}
