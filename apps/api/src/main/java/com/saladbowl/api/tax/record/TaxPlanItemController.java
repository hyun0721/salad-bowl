package com.saladbowl.api.tax.record;

import com.saladbowl.api.auth.CurrentUser;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.CompleteRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.ReopenRequest;
import com.saladbowl.api.tax.record.TaxRecordDtos.TaxYearView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 로그인한 회원 본인의 지출계획 항목. 조회는 연도 기록 응답(GET /tax/years/{year})의 planItems로 한다. */
@RestController
@RequestMapping("/tax/years/{year}/plan-items")
public class TaxPlanItemController {

    private final TaxPlanItemService service;

    public TaxPlanItemController(TaxPlanItemService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<TaxYearView> add(@CurrentUser Long userId, @PathVariable @Min(1000) @Max(9999) int year,
                                           @Valid @RequestBody PlanItemRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.add(userId, year, request));
    }

    @PutMapping("/{itemId}")
    public TaxYearView update(@CurrentUser Long userId, @PathVariable @Min(1000) @Max(9999) int year,
                              @PathVariable long itemId, @Valid @RequestBody PlanItemRequest request) {
        return service.update(userId, year, itemId, request);
    }

    @DeleteMapping("/{itemId}")
    public ResponseEntity<Void> delete(@CurrentUser Long userId, @PathVariable @Min(1000) @Max(9999) int year,
                                       @PathVariable long itemId, @RequestParam long rowVersion) {
        service.delete(userId, year, itemId, rowVersion);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{itemId}/complete")
    public TaxYearView complete(@CurrentUser Long userId, @PathVariable @Min(1000) @Max(9999) int year,
                                @PathVariable long itemId, @Valid @RequestBody CompleteRequest request) {
        return service.complete(userId, year, itemId, request);
    }

    @PostMapping("/{itemId}/reopen")
    public TaxYearView reopen(@CurrentUser Long userId, @PathVariable @Min(1000) @Max(9999) int year,
                              @PathVariable long itemId, @Valid @RequestBody ReopenRequest request) {
        return service.reopen(userId, year, itemId, request.rowVersion());
    }
}
