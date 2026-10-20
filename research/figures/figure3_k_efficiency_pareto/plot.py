"""
Figure 3: Clinical Context Token Consumption & Synthesis Latency as f(Top-K)
==============================================================================
Dual-panel line chart with markers and error bars demonstrating that K=5
represents the optimal Pareto frontier — balancing clinical context richness
against token/latency overhead.

Panel A: Mean estimated tokens fed to LLM prompt vs. K
Panel B: Mean Gemini LLM synthesis latency (seconds) vs. K

Only includes queries where chunks were actually retrieved (tokens > 0)
and LLM was actually invoked (synthesis_latency_ms > 1.0).

Usage:
    python backend/data/figures/figure3_k_efficiency_pareto/plot.py
"""

import pathlib
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.ticker as mticker
import numpy as np

# ── Paths ────────────────────────────────────────────────────────────────
SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
DATA_CSV = SCRIPT_DIR.parents[1] / "rag_benchmark_telemetry.csv"
OUT_PNG = SCRIPT_DIR / "figure3_k_efficiency_pareto.png"
OUT_PDF = SCRIPT_DIR / "figure3_k_efficiency_pareto.pdf"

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
COLOR_TOKENS  = "#457B9D"   # Steel Blue — token consumption
COLOR_LATENCY = "#E76F51"   # Coral — synthesis latency
COLOR_OPTIMAL = "#2A9D8F"   # Teal — K=5 highlight
COLOR_DARK    = "#264653"   # Dark Slate — text & accents

K_VALUES = [3, 5, 10]

# ── Load Data ────────────────────────────────────────────────────────────
df = pd.read_csv(DATA_CSV)
print(f"Loaded {len(df)} benchmark rows from {DATA_CSV.name}")

# ── Panel A data: Estimated tokens for authorized queries ────────────────
df_tokens = df[df["estimated_tokens"] > 0].copy()
print(f"\nPanel A — Queries with retrieved tokens: {len(df_tokens)}")

token_agg = (
    df_tokens.groupby("k")["estimated_tokens"]
    .agg(["mean", "std", "count"])
    .reindex(K_VALUES)
)
token_agg["se"] = token_agg["std"] / np.sqrt(token_agg["count"])

print("  Per-K token stats:")
for k in K_VALUES:
    row = token_agg.loc[k]
    print(f"    K={k:>2d}: mean={row['mean']:.0f}, std={row['std']:.0f}, n={row['count']:.0f}")

# ── Panel B data: Synthesis latency for active LLM invocations ───────────
SYNTHESIS_THRESHOLD_MS = 1.0
df_synth = df[df["synthesis_latency_ms"] > SYNTHESIS_THRESHOLD_MS].copy()
df_synth["synthesis_latency_s"] = df_synth["synthesis_latency_ms"] / 1000.0
print(f"\nPanel B — Active LLM syntheses (>{SYNTHESIS_THRESHOLD_MS} ms): {len(df_synth)}")

latency_agg = (
    df_synth.groupby("k")["synthesis_latency_s"]
    .agg(["mean", "std", "count"])
    .reindex(K_VALUES)
)
latency_agg["se"] = latency_agg["std"] / np.sqrt(latency_agg["count"])

print("  Per-K synthesis latency stats:")
for k in K_VALUES:
    row = latency_agg.loc[k]
    print(f"    K={k:>2d}: mean={row['mean']:.2f}s, std={row['std']:.2f}s, n={row['count']:.0f}")

# ── Build Dual-Panel Figure ─────────────────────────────────────────────
fig, (ax_a, ax_b) = plt.subplots(1, 2, figsize=(13, 5.5))

x_pos = np.arange(len(K_VALUES))
x_labels = [f"$K = {k}$" for k in K_VALUES]

# ─── Panel A: Context Tokens ────────────────────────────────────────────
ax_a.errorbar(
    x_pos,
    token_agg["mean"].values,
    yerr=token_agg["se"].values,
    fmt="o-",
    color=COLOR_TOKENS,
    markerfacecolor=COLOR_TOKENS,
    markeredgecolor="white",
    markeredgewidth=1.5,
    markersize=10,
    linewidth=2.0,
    capsize=6,
    capthick=1.5,
    elinewidth=1.5,
    zorder=5,
)

# Data labels above each point
for i, k in enumerate(K_VALUES):
    val = token_agg.loc[k, "mean"]
    n = int(token_agg.loc[k, "count"])
    ax_a.text(
        x_pos[i],
        val + token_agg.loc[k, "se"] + 25,
        f"{val:.0f}\n($n$={n})",
        ha="center",
        va="bottom",
        fontsize=9,
        fontweight="bold",
        color=COLOR_TOKENS,
    )

# K=5 optimal highlight
ax_a.axvline(
    x=1,  # K=5 is at index 1
    color=COLOR_OPTIMAL,
    linewidth=1.5,
    linestyle="--",
    alpha=0.6,
    zorder=2,
)

ax_a.set_xticks(x_pos)
ax_a.set_xticklabels(x_labels)
ax_a.set_xlabel("Retrieval Depth ($K$)")
ax_a.set_ylabel("Prompt Context Size (Estimated Tokens)")
ax_a.set_title("(A) Context Token Consumption", pad=12)
ax_a.set_ylim(0, None)
ax_a.set_xlim(-0.4, len(K_VALUES) - 0.6)

# ─── Panel B: Synthesis Latency ─────────────────────────────────────────
ax_b.errorbar(
    x_pos,
    latency_agg["mean"].values,
    yerr=latency_agg["se"].values,
    fmt="o-",
    color=COLOR_LATENCY,
    markerfacecolor=COLOR_LATENCY,
    markeredgecolor="white",
    markeredgewidth=1.5,
    markersize=10,
    linewidth=2.0,
    capsize=6,
    capthick=1.5,
    elinewidth=1.5,
    zorder=5,
)

# Data labels above each point
for i, k in enumerate(K_VALUES):
    val = latency_agg.loc[k, "mean"]
    n = int(latency_agg.loc[k, "count"])
    ax_b.text(
        x_pos[i],
        val + latency_agg.loc[k, "se"] + 0.3,
        f"{val:.1f}s\n($n$={n})",
        ha="center",
        va="bottom",
        fontsize=9,
        fontweight="bold",
        color=COLOR_LATENCY,
    )

# K=5 optimal highlight
ax_b.axvline(
    x=1,  # K=5 is at index 1
    color=COLOR_OPTIMAL,
    linewidth=1.5,
    linestyle="--",
    alpha=0.6,
    zorder=2,
)

ax_b.set_xticks(x_pos)
ax_b.set_xticklabels(x_labels)
ax_b.set_xlabel("Retrieval Depth ($K$)")
ax_b.set_ylabel("LLM Synthesis Latency (Seconds)")
ax_b.set_title("(B) Gemini Synthesis Latency", pad=12)
ax_b.set_ylim(0, None)
ax_b.set_xlim(-0.4, len(K_VALUES) - 0.6)

# ─── Shared K=5 callout (no arrow — avoids clashing with line plot) ─────
# Use a subtle shaded vertical band behind K=5 on both panels
for ax in [ax_a, ax_b]:
    ax.axvspan(0.8, 1.2, color=COLOR_OPTIMAL, alpha=0.07, zorder=0)

# Place a clean text label below K=5 on Panel A
ax_a.text(
    1, -0.18,
    "Optimal\nPareto Point",
    transform=ax_a.get_xaxis_transform(),
    fontsize=8.5,
    fontweight="bold",
    color=COLOR_OPTIMAL,
    ha="center",
    va="top",
)

# ─── Shared styling ────────────────────────────────────────────────────
for ax in [ax_a, ax_b]:
    ax.set_axisbelow(True)
    ax.grid(axis="y", alpha=0.3, linewidth=0.5)
    ax.grid(axis="x", visible=False)
    for spine in ["top", "right"]:
        ax.spines[spine].set_visible(False)

# ─── Suptitle & subtitle ───────────────────────────────────────────────
fig.suptitle(
    "Clinical Context Token Consumption & Synthesis Latency as a Function of Top-$K$",
    fontsize=14,
    fontweight="bold",
    y=1.06,
)
fig.text(
    0.5,
    1.01,
    "Demonstrating the efficiency frontier at $K=5$ across longitudinal patient vaults",
    ha="center",
    fontsize=10,
    fontstyle="italic",
    color=COLOR_DARK,
)

plt.tight_layout(rect=[0, 0, 1, 0.95])

# ── Save ─────────────────────────────────────────────────────────────────
fig.savefig(OUT_PNG, dpi=300, bbox_inches="tight", facecolor="white")
fig.savefig(OUT_PDF, bbox_inches="tight", facecolor="white")
print(f"\n[OK] Saved: {OUT_PNG}")
print(f"[OK] Saved: {OUT_PDF}")

plt.close(fig)
