"""
Figure 4: LLM Prompt Context Contamination — Authorized vs. Unrestricted Retrieval
====================================================================================
Grouped bar chart comparing the token volume fed to the LLM under CuraOne's
gated retrieval (authorized-only, clean context) vs. naive unrestricted baseline
(contaminated with unauthorized cross-hospital records).

Shows that baseline pumps 2–4x more tokens into the LLM at higher K, and those
extra tokens are unauthorized patient records from external hospitals.

Usage:
    python backend/data/figures/figure4_context_contamination/plot.py
"""

import pathlib
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.ticker as mticker
import numpy as np

# ── Paths ────────────────────────────────────────────────────────────────
SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
DATA_CSV = SCRIPT_DIR.parents[1] / "rag_benchmark_telemetry.csv"
OUT_PNG = SCRIPT_DIR / "figure4_context_contamination.png"
OUT_PDF = SCRIPT_DIR / "figure4_context_contamination.pdf"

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
COLOR_PROPOSED = "#2A9D8F"   # Teal — CuraOne (clean, authorized-only)
COLOR_BASELINE = "#E63946"   # Crimson — Baseline (contaminated)
COLOR_DARK     = "#264653"   # Dark Slate — text & accents

K_VALUES = [3, 5, 10]

# ── Load Data ────────────────────────────────────────────────────────────
df = pd.read_csv(DATA_CSV)
print(f"Loaded {len(df)} benchmark rows from {DATA_CSV.name}")

# ── Aggregate: Mean tokens per K ────────────────────────────────────────
agg = (
    df.groupby("k")
    .agg(
        curaone_tokens_mean=("estimated_tokens", "mean"),
        curaone_tokens_std=("estimated_tokens", "std"),
        baseline_tokens_mean=("baseline_tokens", "mean"),
        baseline_tokens_std=("baseline_tokens", "std"),
        n=("id", "count"),
    )
    .reindex(K_VALUES)
)
agg["curaone_se"] = agg["curaone_tokens_std"] / np.sqrt(agg["n"])
agg["baseline_se"] = agg["baseline_tokens_std"] / np.sqrt(agg["n"])

print("\nPrompt Token Comparison by K:")
for k in K_VALUES:
    r = agg.loc[k]
    ratio = r["baseline_tokens_mean"] / max(r["curaone_tokens_mean"], 1)
    print(
        f"  K={k:>2d}: CuraOne={r['curaone_tokens_mean']:.0f} tokens, "
        f"Baseline={r['baseline_tokens_mean']:.0f} tokens, "
        f"Ratio={ratio:.1f}x, n={r['n']:.0f}"
    )

# ── Build Grouped Bar Chart ─────────────────────────────────────────────
k_labels = [f"$K = {k}$" for k in K_VALUES]
x = np.arange(len(k_labels))
bar_width = 0.32

fig, ax = plt.subplots(figsize=(9, 6))

# --- Bars ---
bars_curaone = ax.bar(
    x - bar_width / 2,
    agg["curaone_tokens_mean"].values,
    bar_width,
    yerr=agg["curaone_se"].values,
    label="CuraOne Gated (Authorized Only)",
    color=COLOR_PROPOSED,
    edgecolor="white",
    linewidth=0.8,
    capsize=5,
    error_kw=dict(lw=1.2, capthick=1.2, color=COLOR_DARK, alpha=0.6),
    zorder=3,
)
bars_baseline = ax.bar(
    x + bar_width / 2,
    agg["baseline_tokens_mean"].values,
    bar_width,
    yerr=agg["baseline_se"].values,
    label="Naive Baseline (Unrestricted)",
    color=COLOR_BASELINE,
    edgecolor="white",
    linewidth=0.8,
    capsize=5,
    error_kw=dict(lw=1.2, capthick=1.2, color=COLOR_DARK, alpha=0.6),
    zorder=3,
)

# --- Data labels on bars ---
for i, k in enumerate(K_VALUES):
    r = agg.loc[k]

    # CuraOne label
    c_val = r["curaone_tokens_mean"]
    c_y = c_val + r["curaone_se"] + 15
    ax.text(
        x[i] - bar_width / 2,
        max(c_y, 25),
        f"{c_val:.0f}",
        ha="center",
        va="bottom",
        fontsize=10,
        fontweight="bold",
        color=COLOR_PROPOSED,
    )

    # Baseline label
    b_val = r["baseline_tokens_mean"]
    b_y = b_val + r["baseline_se"] + 15
    ax.text(
        x[i] + bar_width / 2,
        b_y,
        f"{b_val:.0f}",
        ha="center",
        va="bottom",
        fontsize=10,
        fontweight="bold",
        color=COLOR_BASELINE,
    )

    # Contamination ratio annotation
    ratio = b_val / max(c_val, 1)
    mid_x = x[i]
    mid_y = b_val + r["baseline_se"] + 60
    ax.annotate(
        f"{ratio:.0f}x more tokens",
        xy=(mid_x, mid_y),
        fontsize=9,
        fontweight="bold",
        color=COLOR_DARK,
        ha="center",
        va="bottom",
        bbox=dict(
            boxstyle="round,pad=0.3",
            facecolor="#fff3f3",
            edgecolor=COLOR_BASELINE,
            alpha=0.85,
            linewidth=0.8,
        ),
    )

# --- Axes ---
ax.set_xlabel("Retrieval Depth ($K$)")
ax.set_ylabel("Tokens Fed to LLM Prompt")
ax.set_xticks(x)
ax.set_xticklabels(k_labels)
ax.set_ylim(0, None)
ax.set_xlim(-0.5, len(k_labels) - 0.5)

# --- Title & subtitle ---
ax.set_title(
    "LLM Prompt Token Contamination: Gated vs. Unrestricted Retrieval",
    pad=20,
)
fig.text(
    0.5,
    0.93,
    "Comparing authorized-only context (CuraOne) vs. contaminated context "
    f"with leaked cross-hospital records (Baseline, $N={len(df)}$)",
    ha="center",
    fontsize=10,
    fontstyle="italic",
    color=COLOR_DARK,
)

# --- Legend ---
ax.legend(
    loc="upper center",
    bbox_to_anchor=(0.5, -0.10),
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
