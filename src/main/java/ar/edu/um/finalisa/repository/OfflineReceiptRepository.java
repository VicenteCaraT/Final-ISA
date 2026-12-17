package ar.edu.um.finalisa.repository;

import ar.edu.um.finalisa.domain.OfflineReceipt;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OfflineReceiptRepository extends JpaRepository<OfflineReceipt, UUID> {}
