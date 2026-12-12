package com.pgmmers.radar.controller.admin;

import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.service.engine.backtest.BacktestService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 策略回测管理端接口（v7.1）：同步纯 CPU 重放，读旁路零写入零外呼。
 *
 * @since 7.1.0
 */
@RestController
@RequestMapping("/services/v1/backtest")
public class BacktestApiController {

    @Autowired
    private BacktestService backtestService;

    /** 执行回测：body={sourceScenarioId, targetScenarioId, beginTime, endTime(ms), limit?}。 */
    @PostMapping
    public CommonResult backtest(@RequestBody BacktestService.BacktestRequest request) {
        CommonResult result = new CommonResult();
        try {
            BacktestService.BacktestReport report = backtestService.backtest(request);
            result.getData().put("report", report);
            result.setSuccess(true);
        } catch (IllegalArgumentException | IllegalStateException e) {
            result.setMsg(e.getMessage());
        }
        return result;
    }
}
