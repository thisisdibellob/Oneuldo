package oneuldo.auth.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.UUID;
import oneuldo.member.domain.Member;
import oneuldo.member.domain.MemberRole;
import oneuldo.member.repository.MemberRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AuthLoginIdentifierTest {
    @Autowired private MockMvc mvc;
    @Autowired private MemberRepository members;
    @Autowired private PasswordEncoder encoder;

    private ResultActions login(String identifier, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + identifier + "\",\"password\":\"" + password + "\"}"));
    }

    @Test
    void 아이디나_이메일_어느_쪽으로도_로그인된다() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String loginId = "tester" + suffix, email = suffix + "@example.com", password = "pass-" + suffix;
        Member member = members.save(new Member(loginId, encoder.encode(password), "테스터", email, MemberRole.CHILD, LocalDate.of(2000, 1, 1)));

        login(loginId, password).andExpect(status().isOk()).andExpect(jsonPath("$.memberId").value(member.getId().toString()));
        login("  " + loginId.toUpperCase() + " ", password).andExpect(status().isOk());
        login(email, password).andExpect(status().isOk()).andExpect(jsonPath("$.memberId").value(member.getId().toString()));

        login(loginId, "wrong-password").andExpect(status().isUnauthorized());
        login("nobody" + suffix, password).andExpect(status().isUnauthorized());
    }
}
