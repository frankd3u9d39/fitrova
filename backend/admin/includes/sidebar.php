<?php
$current_page = basename($_SERVER['PHP_SELF']);

// Helper function to check if a link is active
if (!function_exists('isActive')) {
    function isActive($pageName, $current) {
        return ($pageName === $current)
            ? 'bg-white/10 text-white font-bold ring-1 ring-white/10'
            : 'text-slate-400 hover:bg-white/5 hover:text-white';
    }
}

if (!function_exists('activeIcon')) {
    function activeIcon($pageName, $current) {
        return ($pageName === $current) ? "style=\"font-variation-settings: 'FILL' 1;\"" : "";
    }
}

// Stats for the sidebar monitor (Direct DB query instead of slow and fragile HTTP loopback)
$aiGenerationsToday = 0;
try {
    if (isset($pdo)) {
        $aiGenerationsToday = (int)$pdo->query("SELECT COUNT(*) FROM workout_plans WHERE plan_date = CURDATE()")->fetchColumn();
    }
} catch (PDOException $e) {
    $aiGenerationsToday = 0;
}
$stats = ['ai_generations' => $aiGenerationsToday];
?>
<style>@media (max-height:700px){ #adminSidebar .sb-buffy .bf{ --bf:42px !important } #adminSidebar .sb-buffy .w-\[68px\]{ width:46px } }</style>
<?php require_once __DIR__ . '/buffy.php'; echo buffy_mascot_css(); ?>
<!-- SideNavBar Component -->
<nav id="adminSidebar" class="flex flex-col h-screen w-64 fixed left-0 top-0 bg-[#08110C] p-4 z-50 border-r border-white/5 transition-transform duration-300 -translate-x-full md:translate-x-0">
    <!-- Brand -->
    <div class="mt-1 mb-6 [@media(max-height:700px)]:mb-3 px-2 flex items-center gap-2.5">
        <img src="logo-mark.png" alt="Fitrova" class="h-9 w-auto" />
        <h1 class="font-display text-xl font-extrabold tracking-tight text-white">Fitrova<span class="text-primary">.</span></h1>
    </div>

    <!-- Workspace pill -->
    <div class="mb-5 flex shrink-0 items-center gap-3 rounded-2xl bg-white/5 border border-white/10 p-2.5 [@media(max-height:760px)]:hidden">
        <div class="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center overflow-hidden">
            <?php echo buffy_mascot(26); ?>
        </div>
        <div class="min-w-0">
            <p class="text-[9px] font-bold uppercase tracking-widest text-slate-500">Workspace</p>
            <p class="text-sm font-bold text-white truncate">Admin Nexus</p>
        </div>
    </div>

    <p class="px-3 mb-2 [@media(max-height:700px)]:mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Navigation</p>
    <div class="flex-1 min-h-0 overflow-y-auto space-y-1.5 font-body text-sm font-medium tracking-tight [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <!-- Dashboard -->
        <a class="flex items-center gap-3 px-3.5 py-3 [@media(max-height:700px)]:py-1.5 rounded-2xl transition-all duration-200 active:scale-95 <?php echo isActive('index.php', $current_page); ?>" href="index.php">
            <span class="material-symbols-outlined text-primary" <?php echo activeIcon('index.php', $current_page); ?>>dashboard</span>
            Dashboard
        </a>

        <!-- Users -->
        <a class="flex items-center gap-3 px-3.5 py-3 [@media(max-height:700px)]:py-1.5 rounded-2xl transition-all duration-200 active:scale-95 <?php echo isActive('users.php', $current_page); ?>" href="users.php">
            <span class="material-symbols-outlined text-primary" <?php echo activeIcon('users.php', $current_page); ?>>group</span>
            Users
        </a>

        <!-- Content Control (Exercise Matrix) -->
        <a class="flex items-center gap-3 px-3.5 py-3 [@media(max-height:700px)]:py-1.5 rounded-2xl transition-all duration-200 active:scale-95 <?php echo isActive('exercise_manager.php', $current_page); ?>" href="exercise_manager.php">
            <span class="material-symbols-outlined text-primary" <?php echo activeIcon('exercise_manager.php', $current_page); ?>>movie</span>
            Content
        </a>

        <!-- Analytics & Settings (AI Control) -->
        <a class="flex items-center gap-3 px-3.5 py-3 [@media(max-height:700px)]:py-1.5 rounded-2xl transition-all duration-200 active:scale-95 <?php echo isActive('ai_control.php', $current_page); ?>" href="ai_control.php">
            <span class="material-symbols-outlined text-primary" <?php echo activeIcon('ai_control.php', $current_page); ?>>insights</span>
            Analytics
        </a>

        <!-- App Experience -->
        <a class="flex items-center gap-3 px-3.5 py-3 [@media(max-height:700px)]:py-1.5 rounded-2xl transition-all duration-200 active:scale-95 <?php echo isActive('app_experience.php', $current_page); ?>" href="app_experience.php">
            <span class="material-symbols-outlined text-primary" <?php echo activeIcon('app_experience.php', $current_page); ?>>phone_iphone</span>
            App Experience
        </a>
    </div>

    <div class="mt-auto shrink-0 pt-4 space-y-3 [@media(max-height:700px)]:space-y-2 [@media(max-height:700px)]:pt-2">
        <!-- Buffy status card: the old "AI Heartbeat" counter, now said by the mascot -->
        <div class="relative rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 border border-primary/20 py-4 pl-4 pr-3 [@media(max-height:700px)]:py-2 [@media(max-height:700px)]:pl-3 sb-buffy">
            <div class="flex items-center gap-2">
                <div class="min-w-0 flex-1">
                    <p class="text-[10px] font-bold text-primary mb-1 uppercase tracking-widest flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full <?php echo ($stats['ai_generations'] > 0) ? 'bg-primary animate-pulse' : 'bg-slate-500'; ?>"></span>
                        Buffy
                    </p>
                    <p class="text-xs text-slate-200 font-semibold leading-snug">
                        <?php echo ($stats['ai_generations'] > 0)
                            ? ($stats['ai_generations'] . ' AI plan' . ($stats['ai_generations'] === 1 ? '' : 's') . ' made today.')
                            : 'No AI plans yet today.'; ?>
                    </p>
                </div>
                <span class="relative shrink-0 flex items-end justify-center w-[68px]">
                    <span class="absolute inset-x-1 bottom-0 top-3 rounded-full bg-primary/25 blur-xl"></span>
                    <span class="relative"><?php echo buffy_mascot(60); ?></span>
                </span>
            </div>
        </div>

        <!-- Export Action -->
        <button onclick="globalExportData()" class="w-full flex items-center justify-center gap-2 px-4 py-2.5 [@media(max-height:700px)]:py-1.5 rounded-2xl bg-white/5 text-slate-200 font-bold hover:bg-primary hover:text-[#08110C] transition-all duration-300 active:scale-95 border border-white/10 text-xs">
            <span class="material-symbols-outlined text-[18px]">download</span>
            Export Data
        </button>

        <!-- Account -->
        <div class="flex items-center gap-3 pt-3 border-t border-white/10">
            <?php
                $sbName  = (isset($adminUser) && $adminUser) ? trim(($adminUser['first_name'] ?? '') . ' ' . ($adminUser['last_name'] ?? '')) : 'Admin';
                $sbPhoto = (isset($adminUser) && $adminUser && !empty($adminUser['profile_picture'])) ? $adminUser['profile_picture'] : 'buffy.png';
            ?>
            <div class="w-10 h-10 rounded-full overflow-hidden bg-primary/15 flex items-center justify-center shrink-0">
                <img src="<?php echo htmlspecialchars($sbPhoto); ?>" alt="" class="w-full h-full object-cover" />
            </div>
            <div class="min-w-0 flex-1">
                <p class="text-[9px] font-bold uppercase tracking-widest text-slate-500">User account</p>
                <p class="text-sm font-bold text-white truncate"><?php echo htmlspecialchars($sbName !== '' ? $sbName : 'Admin'); ?></p>
            </div>
            <a href="logout.php" title="Log out" aria-label="Log out" class="shrink-0 p-2 rounded-full text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                <span class="material-symbols-outlined text-[20px]">logout</span>
            </a>
        </div>
    </div>
</nav>

<script>
function globalExportData() {
    // 1. Check if we have an active data table on the page
    const table = document.querySelector('table');
    if (table) {
        let csv = [];
        const rows = table.querySelectorAll('tr');
        for (let i = 0; i < rows.length; i++) {
            // Ignore hidden rows
            if (rows[i].classList.contains('hidden')) continue;
            
            const cols = rows[i].querySelectorAll('td, th');
            let row = [];
            for (let j = 0; j < cols.length - 1; j++) { // Ignore last action column
                // Get clean text content, escape double quotes
                let text = cols[j].textContent.replace(/\s+/g, ' ').trim();
                text = text.replace(/"/g, '""');
                row.push('"' + text + '"');
            }
            csv.push(row.join(','));
        }
        
        // Trigger download
        const csvContent = "data:text/csv;charset=utf-8," + csv.join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "fitrova_export_" + new Date().toISOString().slice(0,10) + ".csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    } else {
        // Fallback for pages without tables (like index.php or ai_control.php)
        let summaryText = "Fitrova Admin Summary Report\n";
        summaryText += "Export Date: " + new Date().toLocaleDateString() + "\n";
        summaryText += "========================================\n\n";
        
        // Collect metric values if they exist
        const totalAthletesEl = document.getElementById('total-athletes');
        const activeTodayEl = document.getElementById('active-today');
        const aiSessionsEl = document.getElementById('ai-sessions');
        const dietAlertsEl = document.getElementById('diet-alerts');
        
        if (totalAthletesEl) summaryText += "Total Athletes: " + totalAthletesEl.textContent.trim() + "\n";
        if (activeTodayEl) summaryText += "Active Athletes Today: " + activeTodayEl.textContent.trim() + "\n";
        if (aiSessionsEl) summaryText += "AI Sessions Today: " + aiSessionsEl.textContent.trim() + "\n";
        if (dietAlertsEl) summaryText += "Diet Alerts Logged: " + dietAlertsEl.textContent.trim() + "\n";
        
        // General text extraction fallback
        summaryText += "\nSystem Core Parameters:\n";
        const textareas = document.querySelectorAll('textarea');
        textareas.forEach(ta => {
            const label = ta.previousElementSibling ? ta.previousElementSibling.textContent.trim() : 'Setting';
            summaryText += `${label}:\n${ta.value}\n---\n`;
        });
        
        const blob = new Blob([summaryText], { type: 'text/plain' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "fitrova_summary_" + new Date().toISOString().slice(0,10) + ".txt";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}
</script>

<!-- Mobile Sidebar Backdrop Overlay -->
<div id="sidebarBackdrop" onclick="toggleMobileSidebar(event)" class="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 hidden md:hidden"></div>

<script>
function toggleMobileSidebar(event) {
    if (event) event.stopPropagation();
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    
    if (sidebar.classList.contains('-translate-x-full')) {
        sidebar.classList.remove('-translate-x-full');
        sidebar.classList.add('translate-x-0');
        backdrop.classList.remove('hidden');
    } else {
        sidebar.classList.add('-translate-x-full');
        sidebar.classList.remove('translate-x-0');
        backdrop.classList.add('hidden');
    }
}
</script>
