package com.saladbowl.api.tax.record;

import com.saladbowl.api.auth.CurrentUser;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.CompleteRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.OwnedPlanItemRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemView;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.ReopenRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 연도 기록과 무관한 회원 소유 지출계획. */
@RestController
@RequestMapping("/plan-items")
public class OwnedPlanItemController {

    private final TaxPlanItemService service;

    public OwnedPlanItemController(TaxPlanItemService service) {
        this.service = service;
    }

    @GetMapping
    public List<PlanItemView> list(@CurrentUser Long userId, @RequestParam @Min(1000) @Max(9999) int year) {
        return service.list(userId, year);
    }

    @PostMapping
    public ResponseEntity<PlanItemView> add(@CurrentUser Long userId, @Valid @RequestBody OwnedPlanItemRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.addOwned(userId, request));
    }

    @PutMapping("/{id}")
    public PlanItemView update(@CurrentUser Long userId, @PathVariable long id,
                               @Valid @RequestBody OwnedPlanItemRequest request) {
        return service.updateOwned(userId, id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@CurrentUser Long userId, @PathVariable long id, @RequestParam long rowVersion) {
        service.deleteOwned(userId, id, rowVersion);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/complete")
    public PlanItemView complete(@CurrentUser Long userId, @PathVariable long id,
                                 @Valid @RequestBody CompleteRequest request) {
        return service.completeOwned(userId, id, request);
    }

    @PostMapping("/{id}/reopen")
    public PlanItemView reopen(@CurrentUser Long userId, @PathVariable long id,
                               @Valid @RequestBody ReopenRequest request) {
        return service.reopenOwned(userId, id, request.rowVersion());
    }
}
