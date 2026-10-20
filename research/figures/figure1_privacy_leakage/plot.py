"""
Figure 1: Cross-Hospital Privacy Leakage Rate vs. Retrieval Depth (K)
======================================================================
Grouped bar chart comparing CuraOne's proposed in-database gated retrieval
(0% privacy leakage) against a naive unrestricted baseline (~97% leakage)
across retrieval depths K ∈ {3, 5, 10}.

Usage:
    python backend/data/figures/figure1_privacy_leakage/plot.py
"""

import pathlib
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.ticker as mticker
import numpy as np

# ── Paths ────────────────────────────────────────────────────────────────
SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
DATA_CSV = SCRIPT_DIR.parents[1] / "rag_benchmark_telemetry.csv"
OUT_PNG = SCRIPT_DIR / "figure1_privacy_leakage.png"
OUT_PDF = SCRIPT_DIR / "figure1_privacy_leakage.pdf"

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
COLOR_PROPOSED = "#2A9D8F"   # Teal / Emerald — CuraOne Zero-Trust
COLOR_BASELINE = "#E63946"   # Crimson — Naive Unrestricted Baseline
COLOR_DARK     = "#264653"   # Dark Slate — text & accents

# ── Load Data ────────────────────────────────────────────────────────────
df = pd.read_csv(DATA_CSV)
print(f"Loaded {len(df)} benchmark rows from {DATA_CSV.name}")

# ── Aggregate: Mean leakage per K ────────────────────────────────────────
agg = (
    df.groupby("k")
    .agg(
        proposed_mean=("privacy_leakage_percent", "mean"),
        baseline_mean=("baseline_leakage_percent", "mean"),
        n=("id", "count"),
    )
    .reset_index()
)

print("\nAggregated Privacy Leakage by K:")
print(agg.to_string(index=False))

# ── Build Grouped Bar Chart ─────────────────────────────────────────────
k_labels = [f"$K = {k}$" for k in agg["k"]]
x = np.arange(len(k_labels))
bar_width = 0.32

fig, ax = plt.subplots(figsize=(8, 5.5))

# --- Bars ---
bars_proposed = ax.bar(
    x - bar_width / 2,
    agg["proposed_mean"],
    bar_width,
    label="Proposed Zero-Trust Gated",
    color=COLOR_PROPOSED,
    edgecolor="white",
    linewidth=0.8,
    zorder=3,
)
bars_baseline = ax.bar(
    x + bar_width / 2,
    agg["baseline_mean"],
    bar_width,
    label="Naive Unrestricted Baseline",
    color=COLOR_BASELINE,
    edgecolor="white",
    linewidth=0.8,
    zorder=3,
)

# --- Data labels on bars ---
for bar, color in [(bars_proposed, COLOR_PROPOSED), (bars_baseline, COLOR_BASELINE)]:
    for rect in bar:
        height = rect.get_height()
        if height < 1.0:
            # For 0% bars: place label just above the axis
            label_y = 2.5
        else:
            # For tall bars: place label above the bar top
            label_y = height + 2.0
        ax.text(
            rect.get_x() + rect.get_width() / 2,
            label_y,
            f"{height:.1f}%",
            ha="center",
            va="bottom",
            fontsize=10,
            fontweight="bold",
            color=color,
        )

# --- Reference lines ---
ax.axhline(
    y=100,
    color=COLOR_DARK,
    linewidth=0.6,
    linestyle="--",
    alpha=0.5,
    zorder=1,
    label="_nolegend_",
)
ax.text(
    -0.42,
    101.5,
    "100% threshold",
    fontsize=8,
    color=COLOR_DARK,
    alpha=0.6,
    ha="left",
)

# --- Axes ---
ax.set_xlabel("Retrieval Depth ($K$)")
ax.set_ylabel("Privacy Leakage Rate (%)")
ax.set_xticks(x)
ax.set_xticklabels(k_labels)
ax.set_ylim(0, 115)
ax.set_xlim(-0.5, len(k_labels) - 0.5)
ax.yaxis.set_major_locator(mticker.MultipleLocator(20))
ax.yaxis.set_minor_locator(mticker.MultipleLocator(10))

# --- Title & subtitle ---
ax.set_title(
    "Cross-Hospital Privacy Leakage Rate vs. Retrieval Depth ($K$)",
    pad=20,
)
fig.text(
    0.5,
    0.92,
    f"Comparing Proposed In-Database Gated Retrieval vs. Naive Unrestricted Retrieval ($N={len(df)}$)",
    ha="center",
    fontsize=10,
    fontstyle="italic",
    color=COLOR_DARK,
)

# --- Legend ---
ax.legend(
    loc="upper center",
    bbox_to_anchor=(0.5, -0.12),
    ncol=2,
    frameon=True,
    framealpha=0.9,
    edgecolor="#cccccc",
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
