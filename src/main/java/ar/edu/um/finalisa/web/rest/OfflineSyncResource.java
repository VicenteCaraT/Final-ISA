package ar.edu.um.finalisa.web.rest;

import ar.edu.um.finalisa.service.OfflineConflictException;
import ar.edu.um.finalisa.service.OfflineSyncService;
import ar.edu.um.finalisa.service.dto.OfflineCommand;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/offline-sync")
public class OfflineSyncResource {

    private final OfflineSyncService service;

    public OfflineSyncResource(OfflineSyncService service) {
        this.service = service;
    }

    @PostMapping
    public OfflineCommand.Result sync(@Valid @RequestBody OfflineCommand command, Principal principal) {
        return service.apply(command, principal.getName());
    }

    @ExceptionHandler(OfflineConflictException.class)
    public ResponseEntity<Map<String, String>> conflict(OfflineConflictException exception) {
        return ResponseEntity.status(409).body(Map.of("detail", exception.getMessage()));
    }
}
