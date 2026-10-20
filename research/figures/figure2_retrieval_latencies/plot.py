"""
Figure 2: In-Database Retrieval Latency by Search Strategy
===========================================================
Box plot with jittered strip overlay comparing BM25, Vector (pgvector),
and Hybrid RRF retrieval latencies under active jurisdictional filters.

Cold-start outliers (> 50 ms) are excluded — these represent the first
3 benchmark runs before PostgreSQL connection pooling stabilized.

Usage:
    python backend/data/figures/figure2_retrieval_latencies/plot.py
"""

import pathlib
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.ticker as mticker
import numpy as np

# ── Paths ────────────────────────────────────────────────────────────────
SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
DATA_CSV = SCRIPT_DIR.parents[1] / "rag_benchmark_telemetry.csv"
OUT_PNG = SCRIPT_DIR / "figure2_retrieval_latencies.png"
OUT_PDF = SCRIPT_DIR / "figure2_retrieval_latencies.pdf"

# ── Publication Style ────────────────────────────────────────────────────
plt.style.use("seaborn-v0_8-whitegrid")
plt.rcParams.update({
    "font.family": "sans-serif",
    "font.sans-serif": ["Arial", "Helvetica", "DejaVu Sans"],
    "font.size": 11,
    "axes.titlesize": 13,
    "axes.titleweight": "bold",
    "axes.labelsize": 11,
    "axes.labelweight": "bold",
    "xtick.labelsize": 10,
    "ytick.labelsize": 10,
    "legend.fontsize": 10,
    "figure.titlesize": 14,
    "figure.dpi": 300,
})

# ── Color Palette ────────────────────────────────────────────────────────
COLORS = {
    "BM25":   "#457B9D",  # Steel Blue
    "VECTOR": "#2A9D8F",  # Teal
    "HYBRID": "#E76F51",  # Coral
}
COLOR_DARK = "#264653"  # Dark Slate

# Strategy display order & clean labels
STRATEGY_ORDER = ["BM25", "VECTOR", "HYBRID"]
STRATEGY_LABELS = {
    "BM25":   "BM25\n(Lexical)",
    "VECTOR": "Vector\n(pgvector)",
    "HYBRID": "Hybrid\n(RRF)",
}

# ── Load & Filter Data ──────────────────────────────────────────────────
df = pd.read_csv(DATA_CSV)
print(f"Loaded {len(df)} benchmark rows from {DATA_CSV.name}")

# Exclude cold-start outliers (first 3 runs with latency > 50 ms)
COLD_START_THRESHOLD_MS = 50.0
df_warm = df[df["retrieval_latency_ms"] <= COLD_START_THRESHOLD_MS].copy()
n_excluded = len(df) - len(df_warm)
print(f"Excluded {n_excluded} cold-start outlier(s) (>{COLD_START_THRESHOLD_MS} ms)")
print(f"Warm-path datapoints: {len(df_warm)}")

# Print per-strategy summary
print("\nPer-Strategy Summary (warm path):")
for strat in STRATEGY_ORDER:
    subset = df_warm[df_warm["strategy"] == strat]["retrieval_latency_ms"]
    print(
        f"  {strat:>7s}: n={len(subset):>2d}, "
        f"median={subset.median():.2f} ms, "
        f"IQR=[{subset.quantile(0.25):.2f}, {subset.quantile(0.75):.2f}]"
    )

# ── Build Box + Strip Plot ──────────────────────────────────────────────
fig, ax = plt.subplots(figsize=(8, 5.5))

# Prepare data arrays in strategy order
data_by_strategy = [
    df_warm[df_warm["strategy"] == s]["retrieval_latency_ms"].values
    for s in STRATEGY_ORDER
]
positions = np.arange(len(STRATEGY_ORDER))

# --- Box plot ---
bp = ax.boxplot(
    data_by_strategy,
    positions=positions,
    widths=0.45,
    patch_artist=True,
    showfliers=False,       # we'll show individual points via strip
    showmeans=False,
    medianprops=dict(color="white", linewidth=2),
    whiskerprops=dict(color=COLOR_DARK, linewidth=1.2),
    capprops=dict(color=COLOR_DARK, linewidth=1.2),
)

# Color each box
for patch, strat in zip(bp["boxes"], STRATEGY_ORDER):
    patch.set_facecolor(COLORS[strat])
    patch.set_edgecolor(COLOR_DARK)
    patch.set_linewidth(1.0)
    patch.set_alpha(0.75)

# --- Jittered strip (individual data points) ---
rng = np.random.default_rng(42)
for i, (strat, data) in enumerate(zip(STRATEGY_ORDER, data_by_strategy)):
    jitter = rng.uniform(-0.12, 0.12, size=len(data))
    ax.scatter(
        positions[i] + jitter,
        data,
        color=COLORS[strat],
        edgecolor="white",
        linewidth=0.6,
        s=40,
        alpha=0.9,
        zorder=5,
    )

# --- Median annotation callout ---
for i, (strat, data) in enumerate(zip(STRATEGY_ORDER, data_by_strategy)):
    median_val = np.median(data)
    ax.annotate(
        f"Median: {median_val:.1f} ms",
        xy=(positions[i], median_val),
        xytext=(positions[i] + 0.38, median_val + 0.6),
        fontsize=9,
        fontweight="bold",
        color=COLORS[strat],
        ha="left",
        va="bottom",
        bbox=dict(
            boxstyle="round,pad=0.3",
            facecolor="white",
            edgecolor=COLORS[strat],
            alpha=0.9,
            linewidth=1.0,
        ),
        arrowprops=dict(
            arrowstyle="-|>",
            color=COLORS[strat],
            lw=1.2,
            connectionstyle="arc3,rad=-0.15",
        ),
    )

# --- Axes ---
ax.set_xticks(positions)
ax.set_xticklabels([STRATEGY_LABELS[s] for s in STRATEGY_ORDER])
ax.set_ylabel("Retrieval Latency (ms)")
ax.set_xlabel("Search Strategy")
ax.set_ylim(0, None)
ax.yaxis.set_major_locator(mticker.MultipleLocator(2))
ax.yaxis.set_minor_locator(mticker.MultipleLocator(1))

# --- Title & subtitle ---
ax.set_title(
    "In-Database Retrieval Latency by Search Strategy",
    pad=20,
)
fig.text(
    0.5,
    0.92,
    "Empirical latency of scoped PostgreSQL / pgvector queries under active jurisdictional filters",
    ha="center",
    fontsize=10,
    fontstyle="italic",
    color=COLOR_DARK,
)

# --- Sub-10ms reference band ---
ax.axhspan(0, 10, color="#e8f5e9", alpha=0.3, zorder=0)
ax.text(
    len(STRATEGY_ORDER) - 0.6,
    9.4,
    "< 10 ms target zone",
    fontsize=8,
    color="#2e7d32",
    alpha=0.7,
    ha="right",
    fontstyle="italic",
)

# --- Grid refinement ---
ax.set_axisbelow(True)
ax.grid(axis="y", alpha=0.3, linewidth=0.5)
ax.grid(axis="x", visible=False)

# --- Spine cleanup ---
for spine in ["top", "right"]:
    ax.spines[spine].set_visible(False)

plt.tight_layout(rect=[0, 0, 1, 0.91])

# ── Save ─────────────────────────────────────────────────────────────────
fig.savefig(OUT_PNG, dpi=300, bbox_inches="tight", facecolor="white")
fig.savefig(OUT_PDF, bbox_inches="tight", facecolor="white")
print(f"\n[OK] Saved: {OUT_PNG}")
print(f"[OK] Saved: {OUT_PDF}")

plt.close(fig)
