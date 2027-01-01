"""Independent per-hop waiting times, in integer slots. Standard library only."""

import collections
import json
import math
import platform
import random
import sys


def simulate(hops, jitter, trials, seed, deadline):
    rng = random.Random(seed)
    counts = collections.Counter(
        sum(1 + rng.randint(0, jitter) for _ in range(hops)) for _ in range(trials)
    )
    histogram = sorted(counts.items())
    seen = 0
    for delay, count in histogram:
        seen += count
        if seen >= math.ceil(0.95 * trials):
            p95 = delay
            break
    return {
        "version": 1,
        "python": platform.python_version(),
        "maximum": max(counts),
        "p95": p95,
        "missed": sum(n for d, n in histogram if d > deadline),
        "histogram": histogram,
    }


if __name__ == "__main__":
    print(json.dumps(simulate(*map(int, sys.argv[1:]))))
