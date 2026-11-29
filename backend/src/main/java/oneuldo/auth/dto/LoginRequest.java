package oneuldo.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(

    // Holds the login ID or the email; the JSON key stays "email" so existing clients keep working.
    @NotBlank(message = "{auth.email.required}")
    String email,

    @NotBlank(message = "{auth.password.required}")
    @Size(min = 8, message = "{auth.password.size}")
    String password
) {
}
