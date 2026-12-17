package ar.edu.um.finalisa.domain;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "offline_receipt")
public class OfflineReceipt {

    @Id
    private UUID id;

    @Column(name = "user_login", nullable = false)
    private String userLogin;

    @Column(name = "request_json", nullable = false, columnDefinition = "text")
    private String requestJson;

    @Column(name = "response_json", nullable = false, columnDefinition = "text")
    private String responseJson;

    protected OfflineReceipt() {}

    public OfflineReceipt(UUID id, String userLogin, String requestJson, String responseJson) {
        this.id = id;
        this.userLogin = userLogin;
        this.requestJson = requestJson;
        this.responseJson = responseJson;
    }

    public String getUserLogin() {
        return userLogin;
    }

    public String getRequestJson() {
        return requestJson;
    }

    public String getResponseJson() {
        return responseJson;
    }
}
