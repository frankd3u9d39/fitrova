<?php
// Shared "light panel on green" look for the admin pages (same as the dashboard).
// Include right AFTER a page's tailwind-config script. It swaps the page's dark colour tokens for
// light ones, so every existing bg-surface / text-on-surface class re-colours without editing markup.
?>
<script>
    Object.assign(tailwind.config.theme.extend.colors, {
        "surface": "#EEF4F0", "background": "#EEF4F0", "on-background": "#0f172a",
        "surface-bright": "#ffffff", "surface-container-lowest": "#ffffff",
        "surface-container-low": "#F6FAF7", "surface-container": "#EDF2EE",
        "surface-container-high": "#E2E8E4", "surface-container-highest": "#D6DED9",
        "surface-variant": "#E6EDE8", "surface-dim": "#E2E8E4",
        "on-surface": "#0f172a", "on-surface-variant": "#64748b",
        "outline": "#cbd5e1", "outline-variant": "#e2e8f0",
        "primary-container": "rgba(22, 163, 74, 0.12)", "on-primary-container": "#15803d",
        "error-container": "#fee2e2", "on-error-container": "#991b1b",
        "tertiary": "#0f172a", "tertiary-container": "#E2E8F0"
    });
</script>
<style>
    body { background: #08110C !important; }
    /* light-theme text on the lime accent is unreadable: use a darker green for text only */
    body .text-primary, body .text-on-primary-container, body .text-primary-fixed-dim { color: #15803d; }
    body [class*="drop-shadow-[0_0_"] { filter: none; }
    /* the shell keeps dark cards dark */
    body .dark-card .text-primary { color: #13ec13; }
    ::selection { background: rgba(19,236,19,.3); }
</style>
