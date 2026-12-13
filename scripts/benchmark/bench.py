#!/usr/bin/env python3
"""Radar 性能基准压测客户端（v7.2，stdlib 零依赖）。

对引擎免鉴权接口 POST /services/v1/uploadInfo 做持续并发压测，双口径统计：
  - 墙钟延迟（客户端发起 → 响应完成，含网络与排队）
  - 引擎分阶段耗时（响应顶层 respTimes.features / respTimes.strategies）

事件键每笔随机（reqId/userId/deviceId/mobile/userIP/amount），消除 AGGREGATE
聚合特征的累积效应（同一事件模板反复提交会使时间窗聚合单调膨胀，见
radar-python-sdk benchmark() docstring 告警）。

用法（单组）：
  python3 bench.py --url localhost:6580 --guid <scenarioGuid> \
      --concurrency 32 --duration 120 --warmup 20 --tag S1-C32-R1 \
      --output result-S1-C32-R1.json
"""
import argparse
import json
import random
import string
import sys
import threading
import time
import urllib.parse
from http.client import HTTPConnection


def pct(sorted_values, p):
    if not sorted_values:
        return 0.0
    idx = min(len(sorted_values) - 1, max(0, int(round(p / 100 * len(sorted_values))) - 1))
    return sorted_values[idx]


def stats(values):
    values = sorted(values)
    return {"p50": round(pct(values, 50), 2), "p95": round(pct(values, 95), 2),
            "p99": round(pct(values, 99), 2), "avg": round(sum(values) / len(values), 2) if values else 0.0}


def rand_token(n=8):
    return "".join(random.choices(string.ascii_lowercase + string.digits, k=n))


def build_event():
    """压测事件：键全随机（对齐 verify-chain 事件形状，amount 随机区间）。"""
    return {
        "eventId": "bm_" + rand_token(12),
        "mobile": "185" + "".join(random.choices(string.digits, k=8)),
        "userId": "u_" + rand_token(10),
        "eventTime": int(time.time() * 1000),
        "userIP": ".".join(str(random.randint(1, 254)) for _ in range(4)),
        "deviceId": "BM-" + rand_token(6),
        "os": random.choice(["ios", "android"]),
        "amount": round(random.uniform(100, 30000), 2),
        "channel": random.choice(["alipay", "wechat", "unionpay"]),
    }


class Worker(threading.Thread):
    def __init__(self, args, deadline, warmup_deadline, samples, lock):
        super().__init__(daemon=True)
        self.args = args
        self.deadline = deadline
        self.warmup_deadline = warmup_deadline
        self.samples = samples
        self.lock = lock
        self.stop_flag = threading.Event()

    def run(self):
        a = self.args
        conn = HTTPConnection(a.url, a.port, timeout=30)
        while not self.stop_flag.is_set() and time.time() < self.deadline:
            event = build_event()
            form = urllib.parse.urlencode({
                "scenarioGuid": a.guid,
                "reqId": event["eventId"],
                "jsonInfo": json.dumps(event, ensure_ascii=False),
            })
            start = time.time()
            try:
                conn.request("POST", "/services/v1/uploadInfo", body=form,
                             headers={"Content-Type": "application/x-www-form-urlencoded"})
                resp = conn.getresponse()
                body = resp.read()
                wall_ms = (time.time() - start) * 1000
                if resp.status != 200:
                    raise IOError("http %s" % resp.status)
                data = json.loads(body)
                if not data.get("success"):
                    raise IOError("biz fail: %s" % str(data.get("msg"))[:80])
                rt = data.get("respTimes") or {}
                in_stat = time.time() >= self.warmup_deadline
                if in_stat:
                    with self.lock:
                        self.samples["wall"].append(wall_ms)
                        self.samples["feat"].append(float(rt.get("features", 0) or 0))
                        self.samples["strat"].append(float(rt.get("strategies", 0) or 0))
                        self.samples["ok"] += 1
                else:
                    self.samples["warmup_n"] += 1
            except Exception as e:
                try:
                    conn.close()
                    conn = HTTPConnection(a.url, a.port, timeout=30)
                except Exception:
                    pass
                if time.time() >= self.warmup_deadline:
                    self.samples["err"] += 1
                    msg = str(e)[:60]
                    self.samples["err_msgs"][msg] = self.samples["err_msgs"].get(msg, 0) + 1
        conn.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="localhost")
    ap.add_argument("--port", type=int, default=6580)
    ap.add_argument("--guid", required=True)
    ap.add_argument("--concurrency", type=int, default=8)
    ap.add_argument("--duration", type=int, default=120, help="统计时长（秒），不含预热")
    ap.add_argument("--warmup", type=int, default=20, help="预热时长（秒），样本丢弃")
    ap.add_argument("--tag", default="run")
    ap.add_argument("--output", default=None)
    args = ap.parse_args()

    samples = {"wall": [], "feat": [], "strat": [], "ok": 0, "err": 0, "err_msgs": {}, "warmup_n": 0}
    lock = threading.Lock()
    start = time.time()
    warmup_deadline = start + args.warmup
    deadline = start + args.warmup + args.duration
    workers = [Worker(args, deadline, warmup_deadline, samples, lock) for _ in range(args.concurrency)]
    for w in workers:
        w.start()
    for w in workers:
        w.join(max(0, deadline + 30 - time.time()))
    elapsed = time.time() - warmup_deadline
    total = samples["ok"] + samples["err"]
    result = {
        "tag": args.tag,
        "guid": args.guid,
        "concurrency": args.concurrency,
        "duration_s": args.duration,
        "warmup_dropped": samples["warmup_n"],
        "samples": total,
        "errors": samples["err"],
        "error_rate": round(samples["err"] / total, 5) if total else 1.0,
        "qps": round(total / elapsed, 2) if elapsed > 0 else 0.0,
        "wall_ms": stats(samples["wall"]),
        "engine_features_ms": stats(samples["feat"]),
        "engine_strategies_ms": stats(samples["strat"]),
        "err_msgs": samples["err_msgs"],
    }
    out = json.dumps(result, ensure_ascii=False, indent=2)
    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(out)
    print(out)
    return 0 if total > 0 and result["error_rate"] < 0.01 else 1


if __name__ == "__main__":
    sys.exit(main())
