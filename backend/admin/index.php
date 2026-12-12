<?php
require_once __DIR__ . '/includes/auth_check.php';
require_once __DIR__ . '/../config/db_config.php';

// --- Global Payment Toggle: SSR state load ---
$paymentsEnabled = true;
try {
    $pgStmt = $pdo->query("SELECT setting_value FROM system_settings WHERE setting_key = 'payments_enabled' LIMIT 1");
    $pgVal  = $pgStmt ? $pgStmt->fetchColumn() : null;
    if ($pgVal === null || $pgVal === false) {
        // Seed the row with default ON if it doesn't exist yet
        $pdo->exec("INSERT INTO system_settings (setting_key, setting_value)
            VALUES ('payments_enabled', 'true')
            ON DUPLICATE KEY UPDATE setting_key = setting_key");
        $pgVal = 'true';
    }
    $paymentsEnabled = ($pgVal === 'true');
} catch (Exception $pgEx) {
    $paymentsEnabled = true; // fail open
}

// Relative time ago helper function
function get_time_ago($timestamp) {
    $time_difference = time() - strtotime($timestamp);
    if ($time_difference < 1) { return 'Just now'; }
    $condition = array(
        12 * 30 * 24 * 60 * 60 => 'year',
        30 * 24 * 60 * 60       => 'month',
        24 * 60 * 60            => 'day',
        60 * 60                 => 'hour',
        60                      => 'min',
        1                       => 'sec'
    );
    foreach ($condition as $secs => $str) {
        $d = $time_difference / $secs;
        if ($d >= 1) {
            $t = round($d);
            return $t . ' ' . $str . ($t > 1 ? 's' : '') . ' ago';
        }
    }
    return 'Just now';
}

// Fetch initial data directly via SQL for lightning-fast SSR (eliminating the HTTP loopback bottleneck)
try {
    // 1. Total Users
    $userCount = $pdo->query("SELECT COUNT(*) FROM users")->fetchColumn();
    $newUsersThisWeek = $pdo->query("SELECT COUNT(*) FROM users WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)")->fetchColumn();
    
    // 2. Active Today (Users who logged food or workout today)
    $activeToday = $pdo->query("
        SELECT COUNT(DISTINCT user_id) FROM (
            SELECT user_id FROM nutrition_logs WHERE logged_date = CURDATE()
            UNION
            SELECT user_id FROM workout_logs WHERE completed_date = CURDATE()
        ) as active
    ")->fetchColumn();
    
    // 3. AI Generations Today
    $aiCount = $pdo->query("SELECT COUNT(*) FROM workout_plans WHERE plan_date = CURDATE()")->fetchColumn();
    
    // 4. Calorie Surplus Alerts (Users who are > 500 kcal over goal)
    $surplusAlerts = $pdo->query("
        SELECT COUNT(*) FROM (
            SELECT nl.user_id, SUM(nl.calories) as total_in, up.daily_calorie_goal
            FROM nutrition_logs nl
            JOIN user_profiles up ON nl.user_id = up.user_id
            WHERE nl.logged_date = CURDATE()
            GROUP BY nl.user_id
            HAVING total_in > up.daily_calorie_goal + 500
        ) as overeaters
    ")->fetchColumn();
 
    // 5. Recent Activity Feed (Comprehensive UNION from 7 activity tables)
    $recentActivity = $pdo->query("
        SELECT 
            CONVERT('meal' USING utf8mb4) as type,
            nl.user_id,
            CONVERT(u.first_name USING utf8mb4) as first_name,
            CONVERT(u.last_name USING utf8mb4) as last_name,
            CONVERT(nl.meal_name USING utf8mb4) as workout_name,
            CONVERT(nl.calories USING utf8mb4) as extra_info,
            nl.created_at as completed_date
        FROM nutrition_logs nl
        JOIN users u ON nl.user_id = u.id

        UNION ALL

        SELECT 
            CONVERT('workout' USING utf8mb4) as type,
            wl.user_id,
            CONVERT(u.first_name USING utf8mb4) as first_name,
            CONVERT(u.last_name USING utf8mb4) as last_name,
            CONVERT(wl.workout_name USING utf8mb4) as workout_name,
            CONVERT(wl.duration_minutes USING utf8mb4) as extra_info,
            wl.created_at as completed_date
        FROM workout_logs wl
        JOIN users u ON wl.user_id = u.id

        UNION ALL

        SELECT 
            CONVERT('weight' USING utf8mb4) as type,
            wh.user_id,
            CONVERT(u.first_name USING utf8mb4) as first_name,
            CONVERT(u.last_name USING utf8mb4) as last_name,
            CONVERT(wh.weight USING utf8mb4) as workout_name,
            NULL as extra_info,
            wh.created_at as completed_date
        FROM weight_history wh
        JOIN users u ON wh.user_id = u.id

        UNION ALL

        SELECT 
            CONVERT('challenge_join' USING utf8mb4) as type,
            uc.user_id,
            CONVERT(u.first_name USING utf8mb4) as first_name,
            CONVERT(u.last_name USING utf8mb4) as last_name,
            CONVERT(uc.challenge_key USING utf8mb4) as workout_name,
            NULL as extra_info,
            uc.joined_at as completed_date
        FROM user_challenges uc
        JOIN users u ON uc.user_id = u.id

        UNION ALL

        SELECT 
            CONVERT('chat' USING utf8mb4) as type,
            cm.user_id,
            CONVERT(u.first_name USING utf8mb4) as first_name,
            CONVERT(u.last_name USING utf8mb4) as last_name,
            CONVERT(cm.challenge_key USING utf8mb4) as workout_name,
            CONVERT(cm.message USING utf8mb4) as extra_info,
            cm.created_at as completed_date
        FROM challenge_messages cm
        JOIN users u ON cm.user_id = u.id

        UNION ALL

        SELECT 
            CONVERT('form_check' USING utf8mb4) as type,
            fcl.user_id,
            CONVERT(u.first_name USING utf8mb4) as first_name,
            CONVERT(u.last_name USING utf8mb4) as last_name,
            CONVERT(fcl.exercise_name USING utf8mb4) as workout_name,
            CONVERT(fcl.score USING utf8mb4) as extra_info,
            fcl.created_at as completed_date
        FROM form_check_logs fcl
        JOIN users u ON fcl.user_id = u.id

        UNION ALL

        SELECT 
            CONVERT('payment' USING utf8mb4) as type,
            pt.user_id,
            CONVERT(u.first_name USING utf8mb4) as first_name,
            CONVERT(u.last_name USING utf8mb4) as last_name,
            CONVERT(pt.subscription_tier USING utf8mb4) as workout_name,
            CONVERT(pt.amount USING utf8mb4) as extra_info,
            pt.created_at as completed_date
        FROM payment_transactions pt
        JOIN users u ON pt.user_id = u.id

        ORDER BY completed_date DESC
        LIMIT 30
    ")->fetchAll(PDO::FETCH_ASSOC);
 
    // 6. Calculate 7-day Utilization Trend
    $days = [];
    $labels = [];
    $completedDays = [];
    for ($i = 6; $i >= 0; $i--) {
        $date = date('Y-m-d', strtotime("-$i days"));
        $days[$date] = 0;
        $completedDays[$date] = 0;
        $labels[] = date('D', strtotime("-$i days"));
    }
 
    try {
        $plansTrendStmt = $pdo->query("
            SELECT DATE(created_at) as plan_date, COUNT(*) as count 
            FROM workout_plans 
            WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
            GROUP BY DATE(created_at)
        ");
        while ($row = $plansTrendStmt->fetch(PDO::FETCH_ASSOC)) {
            $date = date('Y-m-d', strtotime($row['plan_date']));
            if (isset($days[$date])) {
                $days[$date] = (int)$row['count'];
            }
        }
    } catch (PDOException $e) {
        try {
            $plansTrendStmt = $pdo->query("
                SELECT plan_date, COUNT(*) as count 
                FROM workout_plans 
                WHERE plan_date >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
                GROUP BY plan_date
            ");
            while ($row = $plansTrendStmt->fetch(PDO::FETCH_ASSOC)) {
                $date = $row['plan_date'];
                if (isset($days[$date])) {
                    $days[$date] = (int)$row['count'];
                }
            }
        } catch (PDOException $ex) {
            // Silently absorb
        }
    }
 
    try {
        $logsTrendStmt = $pdo->query("
            SELECT completed_date, COUNT(*) as count 
            FROM workout_logs 
            WHERE completed_date >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
            GROUP BY completed_date
        ");
        while ($row = $logsTrendStmt->fetch(PDO::FETCH_ASSOC)) {
            $date = $row['completed_date'];
            if (isset($completedDays[$date])) {
                $completedDays[$date] = (int)$row['count'];
            }
        }
    } catch (PDOException $e) {
        // Silently absorb
    }
 
    $statsData = [
        'stats' => [
            'total_users' => (int)$userCount,
            'new_users_week' => (int)$newUsersThisWeek,
            'active_today' => (int)$activeToday,
            'ai_generations' => (int)$aiCount,
            'surplus_alerts' => (int)$surplusAlerts
        ],
        'recent_activity' => $recentActivity,
        'trends' => [
            'labels' => $labels,
            'ai_plans' => array_values($days),
            'completed_workouts' => array_values($completedDays)
        ]
    ];
} catch (Exception $e) {
    // Graceful fallback to prevent server-side crash in case of DB migrations
    $statsData = [
        'stats' => ['total_users' => 0, 'new_users_week' => 0, 'active_today' => 0, 'ai_generations' => 0, 'surplus_alerts' => 0],
        'recent_activity' => [],
        'trends' => [
            'labels' => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            'ai_plans' => [0, 0, 0, 0, 0, 0, 0],
            'completed_workouts' => [0, 0, 0, 0, 0, 0, 0]
        ]
    ];
}
 
$trendsJson = json_encode($statsData['trends']);
?>
<!DOCTYPE html>
<html class="dark" lang="en">
<head>
    <meta charset="utf-8"/>
    <meta content="width=device-width, initial-scale=1.0" name="viewport"/>
    <link rel="icon" type="image/png" href="favicon.png"/>
    <title>Fitrova Admin - System Overview</title>
    <script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
    <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;700;800&display=swap" rel="stylesheet"/>
    <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet"/>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <script id="tailwind-config">
        tailwind.config = {
            darkMode: "class",
            theme: {
                extend: {
                    "colors": {
                        "on-tertiary-fixed": "#ffffff",
                        "error": "#ef4444",
                        "on-secondary-container": "#ffedd5",
                        "tertiary-container": "#1e293b",
                        "surface-container-highest": "#1e293b",
                        "surface": "#070a12",
                        "outline-variant": "#334155",
                        "error-container": "#fee2e2",
                        "on-tertiary-fixed-variant": "#ffffff",
                        "on-error": "#ffffff",
                        "surface-container-high": "#1e293b",
                        "secondary": "#fb923c",
                        "surface-dim": "#0b0f19",
                        "on-error-container": "#7f1d1d",
                        "surface-variant": "#111827",
                        "on-background": "#ffffff",
                        "tertiary-fixed-dim": "#f8faf8",
                        "surface-container": "#111827",
                        "primary-container": "rgba(19, 236, 19, 0.1)",
                        "tertiary": "#ffffff",
                        "surface-bright": "#0d1321",
                        "secondary-fixed-dim": "#f97316",
                        "surface-container-lowest": "#04060b",
                        "primary": "#13ec13",
                        "outline": "#1e293b",
                        "primary-fixed-dim": "#06bf06",
                        "on-secondary-fixed": "#000000",
                        "on-tertiary-container": "#ffffff",
                        "surface-container-low": "#0b0f19",
                        "on-primary-container": "#13ec13",
                        "background": "#070a12",
                        "tertiary-fixed": "#1e293b",
                        "on-secondary": "#ffffff",
                        "on-primary-fixed": "#000000",
                        "primary-fixed": "#13ec13",
                        "on-surface-variant": "#94a3b8",
                        "secondary-fixed": "#fb923c",
                        "inverse-surface": "#ffffff",
                        "inverse-on-surface": "#070a12",
                        "on-surface": "#ffffff",
                        "on-primary": "#070a12",
                        "secondary-container": "#431407",
                        "surface-tint": "#13ec13",
                        "on-tertiary": "#ffffff",
                        "on-secondary-fixed-variant": "#431407",
                        "inverse-primary": "#13ec13",
                        "on-primary-fixed-variant": "#002200"
                    },
                    "borderRadius": {
                        "DEFAULT": "1rem",
                        "lg": "2rem",
                        "xl": "3rem",
                        "full": "9999px"
                    },
                    "fontFamily": {
                        "headline": ["Manrope"],
                        "display": ["Manrope"],
                        "body": ["Manrope"],
                        "label": ["Manrope"]
                    }
                }
            }
        }
    </script>
    <style type="text/tailwindcss">
        @layer utilities {
            .card-shadow {
                box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.2);
            }
            .neon-glow {
                filter: drop-shadow(0 0 8px rgba(19, 236, 19, 0.4));
            }
        }
    </style>
    <style>
        /* The dashboard sits in a light panel, but the shared feed/markup and the poll script
           still use the dark theme's colour names. Re-map them inside the light panel only. */
        .light-panel .text-on-surface { color: #0f172a; }
        .light-panel .text-on-surface-variant { color: #64748b; }
        .light-panel .text-primary { color: #15803d; }
        .light-panel .text-on-primary-container { color: #15803d; }
        .light-panel .border-surface-container { border-color: #e2e8f0; }
        .light-panel .bg-surface-container\/10 { background-color: #f1f5f9; }
        /* ...and put them back on the dark cards */
        .light-panel .dark-card .text-on-surface { color: #ffffff; }
        .light-panel .dark-card .text-on-surface-variant { color: #94a3b8; }
        .light-panel .dark-card .text-primary { color: #13ec13; }
        .light-panel .dark-card .text-error { color: #ef4444; }
    </style>
</head>
<body class="text-on-surface font-body min-h-screen antialiased selection:bg-primary/20 selection:text-on-surface" style="background: #08110C;">

    <?php include __DIR__ . '/includes/sidebar.php'; ?>

    <!-- TopNavBar Component (light variant: it sits inside the rounded panel below) -->
    <?php $adminHeaderLight = true; include __DIR__ . '/includes/header.php'; ?>

    <!-- Main Content Canvas: a light rounded panel on the green backdrop -->
    <main class="light-panel ml-0 md:ml-[17rem] md:mt-4 md:mr-4 md:mb-4 md:rounded-[2rem] bg-[#EEF4F0] text-slate-900 pt-20 px-4 md:px-8 pb-8 min-h-screen md:min-h-[calc(100vh-2rem)]">

        <!-- Title row -->
        <div class="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
                <h2 class="font-display text-3xl font-extrabold tracking-tight text-slate-900">Dashboard</h2>
                <p class="font-body text-sm font-medium text-slate-500 mt-1">Live metrics and global administrative controls.</p>
            </div>
            <div class="flex items-center gap-3">
                <span class="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-white border border-slate-200 text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                    <span class="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                    System Healthy
                </span>
                <button onclick="openBroadcastModal()" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1F14] text-white text-xs font-bold hover:bg-black transition-colors active:scale-95">
                    <span class="material-symbols-outlined text-[18px]">campaign</span>
                    Send Broadcast
                </button>
            </div>
        </div>

        <!-- KPI cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <!-- Total athletes (dark highlight card) -->
            <div class="dark-card bg-[#0B1F14] text-white rounded-3xl p-5 shadow-xl relative overflow-hidden">
                <div class="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-primary/10"></div>
                <div class="relative">
                    <p class="text-[11px] font-semibold text-white/60">Total athletes</p>
                    <h3 id="total-athletes" class="font-display text-[2rem] leading-tight font-extrabold tracking-tight mt-1"><?php echo $statsData['stats']['total_users']; ?></h3>
                    <p class="mt-1 text-[11px] font-bold text-primary flex items-center gap-1">
                        <span class="material-symbols-outlined text-[14px]">arrow_upward</span>
                        <span id="new-users-week">+<?php echo $statsData['stats']['new_users_week']; ?></span> this week
                    </p>
                    <div class="mt-4">
                        <div class="flex justify-between text-[10px] font-semibold text-white/60 mb-1.5">
                            <span>Active today</span>
                            <span id="active-share-label">0%</span>
                        </div>
                        <div class="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div id="active-share-bar" class="h-full rounded-full bg-primary transition-all duration-700" style="width: 0%"></div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Active today -->
            <div class="bg-white rounded-3xl p-5 shadow-sm border border-slate-200/60">
                <div class="flex items-start justify-between">
                    <div>
                        <p class="text-[11px] font-semibold text-slate-500">Active today</p>
                        <h3 id="active-today" class="font-display text-[2rem] leading-tight font-extrabold tracking-tight mt-1 text-slate-900"><?php echo $statsData['stats']['active_today']; ?></h3>
                        <p class="mt-1 text-[11px] font-bold text-emerald-700 flex items-center">
                            <span class="flex h-2 w-2 relative mr-1.5">
                                <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                <span class="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                            </span>
                            LIVE
                        </p>
                    </div>
                    <div id="mini-completed" class="flex items-end gap-1 h-12" title="Completed workouts, last 7 days"></div>
                </div>
                <p class="mt-3 text-[10px] font-semibold text-slate-400">Bars: completed workouts, last 7 days</p>
            </div>

            <!-- AI sessions today -->
            <div class="bg-white rounded-3xl p-5 shadow-sm border border-slate-200/60">
                <div class="flex items-start justify-between">
                    <div>
                        <p class="text-[11px] font-semibold text-slate-500">AI sessions today</p>
                        <h3 id="ai-sessions" class="font-display text-[2rem] leading-tight font-extrabold tracking-tight mt-1 text-slate-900"><?php echo $statsData['stats']['ai_generations']; ?></h3>
                        <p class="mt-1 text-[11px] font-bold text-emerald-700">AI workout plans</p>
                    </div>
                    <div id="mini-ai" class="flex items-end gap-1 h-12" title="AI plans, last 7 days"></div>
                </div>
                <p class="mt-3 text-[10px] font-semibold text-slate-400">Bars: AI plans, last 7 days</p>
            </div>

            <!-- Diet alerts -->
            <div class="bg-white rounded-3xl p-5 shadow-sm border border-red-200/70">
                <div class="flex items-start justify-between">
                    <div>
                        <p class="text-[11px] font-semibold text-red-600">Diet alerts</p>
                        <h3 id="diet-alerts" class="font-display text-[2rem] leading-tight font-extrabold tracking-tight mt-1 text-red-600"><?php echo $statsData['stats']['surplus_alerts']; ?></h3>
                        <p class="mt-1 text-[11px] font-bold text-red-600 uppercase tracking-widest">Critical</p>
                    </div>
                    <div class="w-11 h-11 rounded-2xl bg-red-50 flex items-center justify-center">
                        <span class="material-symbols-outlined text-red-500">warning</span>
                    </div>
                </div>
                <p class="mt-3 text-[10px] font-semibold text-slate-400">Athletes over their calorie goal by 500+ today</p>
            </div>
        </div>

        <!-- Chart + Buffy -->
        <div class="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
            <div class="xl:col-span-2 bg-white rounded-3xl p-5 md:p-6 shadow-sm border border-slate-200/60 flex flex-col h-[380px]">
                <div class="flex flex-wrap justify-between items-start gap-3 mb-3">
                    <div>
                        <h3 class="font-headline text-base font-extrabold text-slate-900">Activity this week</h3>
                        <div class="flex items-center gap-4 mt-1.5 text-[11px] font-semibold text-slate-500">
                            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:#BDE7C4"></span>AI plans</span>
                            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:#22C55E"></span>Completed workouts</span>
                        </div>
                    </div>
                    <span class="px-3 py-1.5 rounded-lg bg-[#0B1F14] text-white text-[11px] font-bold">Last 7 days</span>
                </div>
                <div class="flex-1 relative w-full min-h-0">
                    <canvas id="utilizationChart"></canvas>
                </div>
            </div>

            <!-- Buffy card -->
            <div class="rounded-3xl p-5 md:p-6 bg-[#DCEEDF] border border-emerald-200/70 relative overflow-hidden flex flex-col">
                <div class="absolute -right-1 -top-1 pointer-events-none select-none" role="img" aria-label="Buffy"><?php echo buffy_mascot(116); ?></div>
                <p class="text-[11px] font-semibold text-emerald-900/70">This week</p>
                <div class="flex items-baseline gap-2 mt-1">
                    <span id="week-workouts" class="font-display text-5xl leading-none font-extrabold tracking-tight text-slate-900">0</span>
                    <span class="text-xs font-bold text-emerald-900/60 uppercase tracking-wide">workouts</span>
                </div>
                <p class="mt-1 text-[11px] font-bold text-emerald-800">completed by your athletes</p>

                <div id="buffy-bubble" class="relative mt-5 mr-2 rounded-2xl rounded-tl-md bg-white/80 border border-white px-4 py-3 text-[13px] font-semibold leading-snug text-slate-800 shadow-sm">
                    Hi, I'm Buffy! Let me look at today's numbers...
                </div>

                <div class="mt-auto pt-5 space-y-3">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-full bg-white/70 flex items-center justify-center text-emerald-700">
                            <span class="material-symbols-outlined text-[18px]">auto_awesome</span>
                        </div>
                        <div class="flex-1">
                            <p class="text-sm font-bold text-slate-900">AI plans</p>
                            <p class="text-[11px] font-semibold text-emerald-900/60">made this week</p>
                        </div>
                        <span id="week-ai" class="text-lg font-extrabold text-slate-900">0</span>
                    </div>
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-full bg-white/70 flex items-center justify-center text-emerald-700">
                            <span class="material-symbols-outlined text-[18px]">person_add</span>
                        </div>
                        <div class="flex-1">
                            <p class="text-sm font-bold text-slate-900">New athletes</p>
                            <p class="text-[11px] font-semibold text-emerald-900/60">joined this week</p>
                        </div>
                        <span id="week-new" class="text-lg font-extrabold text-slate-900"><?php echo (int)$statsData['stats']['new_users_week']; ?></span>
                    </div>
                </div>
            </div>
        </div>

        <!-- Live activity + Command center -->
        <div class="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <!-- Activity Feed -->
            <div class="xl:col-span-2 bg-white rounded-3xl p-5 md:p-6 shadow-sm border border-slate-200/60">
                <div class="flex justify-between items-center mb-3">
                    <h3 class="font-headline text-base font-extrabold text-slate-900">Live activity</h3>
                    <span class="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                        <span class="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                        Updates every 10s
                    </span>
                </div>
                <div id="pulse-feed-container" class="space-y-0 max-h-[460px] overflow-y-auto pr-1">
                    <?php foreach ($statsData['recent_activity'] as $activity):
                        $sig = htmlspecialchars($activity['first_name'] . '-' . $activity['workout_name'] . '-' . $activity['completed_date'] . '-' . $activity['type']);

                        $type = $activity['type'];
                        $userName = htmlspecialchars($activity['first_name'] . ' ' . $activity['last_name']);
                        $timeAgo = get_time_ago($activity['completed_date']);

                        // Default fallback mapping
                        $icon = 'info';
                        $iconColor = 'bg-blue-500/10 text-blue-500';
                        $badgeColor = 'bg-blue-500/10 text-blue-500';
                        $message = '';
                        $ping = false;

                        switch ($type) {
                            case 'workout':
                                $icon = 'rocket_launch';
                                $iconColor = 'bg-primary-container text-on-primary-container';
                                $badgeColor = 'bg-primary/10 text-primary';
                                $message = $userName . ' completed workout: <span class="text-on-surface font-semibold">' . htmlspecialchars($activity['workout_name']) . '</span> (' . htmlspecialchars($activity['extra_info']) . ' mins)';
                                $ping = true;
                                break;
                            case 'meal':
                                $icon = 'restaurant';
                                $iconColor = 'bg-amber-500/10 text-amber-500';
                                $badgeColor = 'bg-amber-500/10 text-amber-500';
                                $message = $userName . ' logged meal: <span class="text-on-surface font-semibold">' . htmlspecialchars($activity['workout_name']) . '</span> (' . htmlspecialchars($activity['extra_info']) . ' kcal)';
                                break;
                            case 'weight':
                                $icon = 'monitor_weight';
                                $iconColor = 'bg-cyan-500/10 text-cyan-500';
                                $badgeColor = 'bg-cyan-500/10 text-cyan-500';
                                $message = $userName . ' updated weight to <span class="text-on-surface font-semibold">' . htmlspecialchars($activity['workout_name']) . ' kg</span>';
                                break;
                            case 'challenge_join':
                                $icon = 'group_add';
                                $iconColor = 'bg-purple-500/10 text-purple-500';
                                $badgeColor = 'bg-purple-500/10 text-purple-500';
                                $challengeFormatted = ucwords(str_replace('_', ' ', $activity['workout_name']));
                                $message = $userName . ' joined challenge: <span class="text-on-surface font-semibold">' . htmlspecialchars($challengeFormatted) . '</span>';
                                break;
                            case 'chat':
                                $icon = 'forum';
                                $iconColor = 'bg-pink-500/10 text-pink-500';
                                $badgeColor = 'bg-pink-500/10 text-pink-500';
                                $challengeFormatted = ucwords(str_replace('_', ' ', $activity['workout_name']));
                                $message = $userName . ' messaged in <span class="text-on-surface font-semibold">' . htmlspecialchars($challengeFormatted) . '</span>: "' . htmlspecialchars($activity['extra_info']) . '"';
                                break;
                            case 'form_check':
                                $icon = 'fact_check';
                                $iconColor = 'bg-yellow-500/10 text-yellow-500';
                                $badgeColor = 'bg-yellow-500/10 text-yellow-500';
                                $message = $userName . ' checked form for <span class="text-on-surface font-semibold">' . htmlspecialchars($activity['workout_name']) . '</span> (Score: <span class="text-on-surface font-semibold">' . htmlspecialchars($activity['extra_info']) . '</span>)';
                                break;
                            case 'payment':
                                $icon = 'credit_card';
                                $iconColor = 'bg-emerald-500/10 text-emerald-500';
                                $badgeColor = 'bg-emerald-500/10 text-emerald-500';
                                $tier = ucwords(str_replace('_', ' ', $activity['workout_name']));
                                $message = $userName . ' subscribed to <span class="text-on-surface font-semibold">' . htmlspecialchars($tier) . '</span> (₦' . number_format($activity['extra_info'], 2) . ')';
                                break;
                        }
                    ?>
                    <div class="flex items-start gap-4 py-4 border-b border-surface-container activity-item transition-all duration-500" data-sig="<?php echo $sig; ?>">
                        <div class="w-10 h-10 rounded-full <?php echo $iconColor; ?> flex items-center justify-center flex-shrink-0 relative">
                            <?php if ($ping): ?>
                                <span class="absolute inset-0 rounded-full border border-primary/30 animate-[ping_2s_ease-out_infinite]"></span>
                            <?php endif; ?>
                            <span class="material-symbols-outlined text-[20px] relative z-10"><?php echo $icon; ?></span>
                        </div>
                        <div>
                            <div class="flex items-center gap-2 mb-1">
                                <span class="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant"><?php echo $timeAgo; ?></span>
                                <span class="px-2 py-0.5 rounded-full <?php echo $badgeColor; ?> text-[9px] font-bold uppercase"><?php echo htmlspecialchars($type); ?></span>
                            </div>
                            <p class="font-body text-sm text-on-surface-variant font-medium"><?php echo $message; ?></p>
                        </div>
                    </div>
                    <?php endforeach; ?>
                    <?php if (empty($statsData['recent_activity'])): ?>
                        <p class="py-10 text-center text-sm font-semibold text-slate-400">No activity yet. Buffy will tell you when something happens.</p>
                    <?php endif; ?>
                </div>
            </div>

            <!-- Command Center (dark accent card) -->
            <div class="dark-card bg-[#0B1F14] text-white rounded-3xl p-5 md:p-6 shadow-xl">
                <h3 class="font-headline text-base font-extrabold text-white mb-4">Command Center</h3>
                <div class="space-y-3">
                    <!-- ══ PAYMENT GATEWAY KILL-SWITCH ══ -->
                    <div id="payment-toggle-card" class="w-full p-4 rounded-2xl border-2 transition-all duration-500 <?php echo $paymentsEnabled ? 'bg-primary/5 border-primary/30' : 'bg-error-container/30 border-error/40'; ?>">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center gap-3">
                                <div id="payment-toggle-icon-wrap" class="w-8 h-8 rounded-full flex items-center justify-center shadow-sm transition-all duration-300 <?php echo $paymentsEnabled ? 'bg-primary/20 text-primary' : 'bg-error/20 text-error'; ?>">
                                    <span class="material-symbols-outlined text-[18px]"><?php echo $paymentsEnabled ? 'payments' : 'money_off'; ?></span>
                                </div>
                                <div>
                                    <p class="font-body text-sm font-bold text-on-surface">Payment Gateway</p>
                                    <p id="payment-toggle-status-label" class="font-label text-[10px] font-bold uppercase tracking-widest <?php echo $paymentsEnabled ? 'text-primary' : 'text-error'; ?>">
                                        <?php echo $paymentsEnabled ? 'Active' : 'Paused'; ?>
                                    </p>
                                </div>
                            </div>
                            <!-- Toggle Switch -->
                            <button
                                id="payment-toggle-btn"
                                onclick="togglePaymentGateway()"
                                aria-label="Toggle payment gateway"
                                class="relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary <?php echo $paymentsEnabled ? 'bg-primary' : 'bg-slate-800'; ?>"
                            >
                                <span id="payment-toggle-knob" class="inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-300 <?php echo $paymentsEnabled ? 'translate-x-6' : 'translate-x-1'; ?>"></span>
                            </button>
                        </div>
                        <p id="payment-toggle-desc" class="mt-3 text-[11px] text-on-surface-variant font-medium leading-relaxed">
                            <?php echo $paymentsEnabled
                                ? 'All Paystack flows are live. Users can subscribe and upgrade.'
                                : 'All payment flows are frozen. No charges or verifications will process.'; ?>
                        </p>
                    </div>

                    <button onclick="openBroadcastModal()" class="w-full flex items-center justify-between p-4 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors group">
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white shadow-sm group-hover:text-primary transition-colors">
                                <span class="material-symbols-outlined text-[18px]">campaign</span>
                            </div>
                            <span class="font-body text-sm font-bold text-white">Broadcast Message</span>
                        </div>
                        <span class="material-symbols-outlined text-slate-400 group-hover:text-primary transition-colors">chevron_right</span>
                    </button>
                    <a href="exercise_manager.php" class="w-full flex items-center justify-between p-4 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors group">
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white shadow-sm group-hover:text-primary transition-colors">
                                <span class="material-symbols-outlined text-[18px]">playlist_play</span>
                            </div>
                            <span class="font-body text-sm font-bold text-white">Review Content Queue</span>
                        </div>
                        <span class="material-symbols-outlined text-slate-400 group-hover:text-primary transition-colors">chevron_right</span>
                    </a>
                    <button onclick="exportFinancials()" class="w-full flex items-center justify-between p-4 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors group">
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white shadow-sm group-hover:text-primary transition-colors">
                                <span class="material-symbols-outlined text-[18px]">request_quote</span>
                            </div>
                            <span class="font-body text-sm font-bold text-white">Export Financials</span>
                        </div>
                        <span class="material-symbols-outlined text-slate-400 group-hover:text-primary transition-colors">chevron_right</span>
                    </button>
                </div>
            </div>
        </div>
    </main>

    <script>
        // Parse trends data from PHP for dynamic charting
        const trendsData = <?php echo $trendsJson; ?>;
        const initialStats = <?php echo json_encode($statsData['stats']); ?>;
        const ctx = document.getElementById('utilizationChart').getContext('2d');

        // Bars: light green = AI plans, green = completed workouts, and today's pair is highlighted dark/neon
        const AI_BAR = '#BDE7C4', AI_TODAY = '#0B1F14';
        const DONE_BAR = '#22C55E', DONE_TODAY = '#13ec13';
        function barColors(len, base, today) {
            return Array.from({ length: len }, (_, i) => (i === len - 1 ? today : base));
        }

        const utilizationChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: trendsData.labels,
                datasets: [
                    {
                        label: 'AI Workout Plans',
                        data: trendsData.ai_plans,
                        backgroundColor: barColors(trendsData.labels.length, AI_BAR, AI_TODAY),
                        borderRadius: 8,
                        borderSkipped: false,
                    },
                    {
                        label: 'Completed Workouts',
                        data: trendsData.completed_workouts,
                        backgroundColor: barColors(trendsData.labels.length, DONE_BAR, DONE_TODAY),
                        borderRadius: 8,
                        borderSkipped: false,
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                categoryPercentage: 0.72,
                barPercentage: 0.9,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#0B1F14',
                        titleColor: '#ffffff',
                        bodyColor: '#d1fae5',
                        cornerRadius: 10,
                        padding: 10,
                        titleFont: { family: 'Manrope', weight: '800' },
                        bodyFont: { family: 'Manrope', weight: '600' }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: '#E2E8F0', borderDash: [4, 4] },
                        border: { display: false },
                        ticks: { color: '#64748b', precision: 0, font: { family: 'Manrope', weight: '600' } }
                    },
                    x: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: { color: '#64748b', font: { family: 'Manrope', weight: '600' } }
                    }
                }
            }
        });

        // ── Dashboard extras: mini bars, Buffy's message and the weekly totals ──
        const sumOf = (arr) => (arr || []).reduce((a, b) => a + (Number(b) || 0), 0);

        function renderMiniBars(id, values, color, todayColor) {
            const el = document.getElementById(id);
            if (!el) return;
            const max = Math.max(1, ...values.map(Number));
            el.innerHTML = values.map((v, i) => {
                const h = Math.max(12, Math.round((Number(v) / max) * 100));
                const c = i === values.length - 1 ? todayColor : color;
                return `<span title="${v}" style="display:block;width:7px;height:${h}%;border-radius:4px;background:${c}"></span>`;
            }).join('');
        }

        function buffyMessage(stats, weekDone) {
            const n = Number(stats.surplus_alerts) || 0;
            if (n > 0) return `${n} athlete${n === 1 ? ' is' : 's are'} over their calorie goal today. Worth a look!`;
            if ((Number(stats.ai_generations) || 0) > 0) return `${stats.ai_generations} AI plan${Number(stats.ai_generations) === 1 ? '' : 's'} made today. Things are moving!`;
            if ((Number(stats.active_today) || 0) > 0) return `${stats.active_today} athlete${Number(stats.active_today) === 1 ? ' is' : 's are'} active today. Nice!`;
            if (weekDone > 0) return `${weekDone} workout${weekDone === 1 ? '' : 's'} completed this week. Quiet today so far.`;
            return "It's quiet so far. I'll let you know when something happens!";
        }

        function renderExtras(stats, trends) {
            const weekDone = sumOf(trends.completed_workouts);
            const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            set('week-workouts', weekDone);
            set('week-ai', sumOf(trends.ai_plans));
            set('week-new', stats.new_users_week);
            set('new-users-week', '+' + stats.new_users_week);
            set('buffy-bubble', buffyMessage(stats, weekDone));

            const total = Number(stats.total_users) || 0;
            const share = total > 0 ? Math.min(100, Math.round((Number(stats.active_today) / total) * 100)) : 0;
            set('active-share-label', share + '%');
            const bar = document.getElementById('active-share-bar');
            if (bar) bar.style.width = share + '%';

            renderMiniBars('mini-completed', trends.completed_workouts, '#BDE7C4', '#16A34A');
            renderMiniBars('mini-ai', trends.ai_plans, '#BDE7C4', '#0B1F14');
        }
        renderExtras(initialStats, trendsData);

        // Dynamic Polling every 10 seconds
        async function fetchDashboardStats() {
            try {
                const response = await fetch('api/dashboard_stats.php');
                if (!response.ok) throw new Error('API request failed');
                const result = await response.json();
                if (result.status === 'success') {
                    updateDashboard(result.data);
                }
            } catch (err) {
                console.error('Failed to poll dashboard stats:', err);
            }
        }

        function updateDashboard(data) {
            // Update stats cards with micro-animations
            updateNumberWithGlow('total-athletes', data.stats.total_users, 'text-primary');
            updateNumberWithGlow('active-today', data.stats.active_today, 'text-primary');
            updateNumberWithGlow('ai-sessions', data.stats.ai_generations, 'text-primary');
            updateNumberWithGlow('diet-alerts', data.stats.surplus_alerts, 'text-error');

            // Update chart data
            if (utilizationChart) {
                const len = data.trends.labels.length;
                utilizationChart.data.labels = data.trends.labels;
                utilizationChart.data.datasets[0].data = data.trends.ai_plans;
                utilizationChart.data.datasets[0].backgroundColor = barColors(len, AI_BAR, AI_TODAY);
                utilizationChart.data.datasets[1].data = data.trends.completed_workouts;
                utilizationChart.data.datasets[1].backgroundColor = barColors(len, DONE_BAR, DONE_TODAY);
                utilizationChart.update('none'); // Update without full transition animations for seamless rendering
            }

            // Mini bars, weekly totals and Buffy's message
            renderExtras(data.stats, data.trends);

            // Update Pulse Feed
            updatePulseFeed(data.recent_activity);
        }

        function updateNumberWithGlow(elementId, newValue, accentClass) {
            const el = document.getElementById(elementId);
            if (!el) return;
            const currentValue = el.textContent.trim();
            if (currentValue !== String(newValue)) {
                el.textContent = newValue;
                // Add scale-up and glowing class
                el.classList.add(accentClass, 'scale-110', 'brightness-125');
                setTimeout(() => {
                    el.classList.remove(accentClass, 'scale-110', 'brightness-125');
                }, 1000);
            }
        }

        function jsTimeAgo(dateStr) {
            const timestamp = Date.parse(dateStr.replace(/-/g, '/')); // cross-browser safety
            if (isNaN(timestamp)) return 'Just now';
            const seconds = Math.floor((new Date() - timestamp) / 1000);
            if (seconds < 1) return 'Just now';
            const intervals = {
                year: 31536000,
                month: 2592000,
                day: 86400,
                hour: 3600,
                minute: 60,
                second: 1
            };
            for (const [unit, secs] of Object.entries(intervals)) {
                const interval = Math.floor(seconds / secs);
                if (interval >= 1) {
                    const label = unit === 'minute' ? 'min' : (unit === 'second' ? 'sec' : unit);
                    return `${interval} ${label}${interval > 1 ? 's' : ''} ago`;
                }
            }
            return 'Just now';
        }

        function updatePulseFeed(activities) {
            const container = document.getElementById('pulse-feed-container');
            if (!container) return;

            // Get current active signatures in the DOM
            const currentItems = Array.from(container.querySelectorAll('.activity-item'));
            const currentSigs = currentItems.map(item => item.getAttribute('data-sig'));

            // Loop backwards to prepend in correct chronological order
            for (let i = activities.length - 1; i >= 0; i--) {
                const activity = activities[i];
                const sig = `${activity.first_name}-${activity.workout_name}-${activity.completed_date}-${activity.type}`;

                // If this activity is not currently visible in the DOM, prepend it beautifully
                if (!currentSigs.includes(sig)) {
                    const itemDiv = document.createElement('div');
                    itemDiv.className = 'flex items-start gap-4 py-4 border-b border-surface-container activity-item opacity-0 -translate-y-4 transition-all duration-700 ease-out border p-2 rounded-2xl';
                    itemDiv.setAttribute('data-sig', sig);

                    const type = activity.type;
                    const fullName = `${activity.first_name} ${activity.last_name}`;
                    const timeLabel = jsTimeAgo(activity.completed_date);
                    
                    let icon = 'info';
                    let iconColor = 'bg-blue-500/10 text-blue-500';
                    let badgeColor = 'bg-blue-500/10 text-blue-500';
                    let message = '';
                    let ping = false;

                    const escapeHtml = (str) => {
                        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                    };

                    const ucWords = (str) => {
                        return String(str || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                    };

                    switch (type) {
                        case 'workout':
                            icon = 'rocket_launch';
                            iconColor = 'bg-primary-container text-on-primary-container';
                            badgeColor = 'bg-primary/10 text-primary';
                            message = `${escapeHtml(fullName)} completed workout: <span class="text-on-surface font-semibold">${escapeHtml(activity.workout_name)}</span> (${escapeHtml(activity.extra_info)} mins)`;
                            ping = true;
                            break;
                        case 'meal':
                            icon = 'restaurant';
                            iconColor = 'bg-amber-500/10 text-amber-500';
                            badgeColor = 'bg-amber-500/10 text-amber-500';
                            message = `${escapeHtml(fullName)} logged meal: <span class="text-on-surface font-semibold">${escapeHtml(activity.workout_name)}</span> (${escapeHtml(activity.extra_info)} kcal)`;
                            break;
                        case 'weight':
                            icon = 'monitor_weight';
                            iconColor = 'bg-cyan-500/10 text-cyan-500';
                            badgeColor = 'bg-cyan-500/10 text-cyan-500';
                            message = `${escapeHtml(fullName)} updated weight to <span class="text-on-surface font-semibold">${escapeHtml(activity.workout_name)} kg</span>`;
                            break;
                        case 'challenge_join':
                            icon = 'group_add';
                            iconColor = 'bg-purple-500/10 text-purple-500';
                            badgeColor = 'bg-purple-500/10 text-purple-500';
                            message = `${escapeHtml(fullName)} joined challenge: <span class="text-on-surface font-semibold">${escapeHtml(ucWords(activity.workout_name))}</span>`;
                            break;
                        case 'chat':
                            icon = 'forum';
                            iconColor = 'bg-pink-500/10 text-pink-500';
                            badgeColor = 'bg-pink-500/10 text-pink-500';
                            message = `${escapeHtml(fullName)} messaged in <span class="text-on-surface font-semibold">${escapeHtml(ucWords(activity.workout_name))}</span>: "${escapeHtml(activity.extra_info)}"`;
                            break;
                        case 'form_check':
                            icon = 'fact_check';
                            iconColor = 'bg-yellow-500/10 text-yellow-500';
                            badgeColor = 'bg-yellow-500/10 text-yellow-500';
                            message = `${escapeHtml(fullName)} checked form for <span class="text-on-surface font-semibold">${escapeHtml(activity.workout_name)}</span> (Score: <span class="text-on-surface font-semibold">${escapeHtml(activity.extra_info)}</span>)`;
                            break;
                        case 'payment':
                            icon = 'credit_card';
                            iconColor = 'bg-emerald-500/10 text-emerald-500';
                            badgeColor = 'bg-emerald-500/10 text-emerald-500';
                            const formattedAmount = parseFloat(activity.extra_info).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                            message = `${escapeHtml(fullName)} subscribed to <span class="text-on-surface font-semibold">${escapeHtml(ucWords(activity.workout_name))}</span> (₦${formattedAmount})`;
                            break;
                    }

                    const pingHtml = ping 
                        ? `<span class="absolute inset-0 rounded-full border border-primary/30 animate-[ping_2s_ease-out_infinite]"></span>`
                        : '';

                    itemDiv.innerHTML = `
                        <div class="w-10 h-10 rounded-full ${iconColor} flex items-center justify-center flex-shrink-0 relative">
                            ${pingHtml}
                            <span class="material-symbols-outlined text-[20px] relative z-10">${icon}</span>
                        </div>
                        <div>
                            <div class="flex items-center gap-2 mb-1">
                                <span class="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">${timeLabel}</span>
                                <span class="px-2 py-0.5 rounded-full ${badgeColor} text-[9px] font-bold uppercase">${escapeHtml(type)}</span>
                            </div>
                            <p class="font-body text-sm text-on-surface-variant font-medium">${message}</p>
                        </div>
                    `;

                    // Prepend to container
                    container.insertBefore(itemDiv, container.firstChild);

                    // Add transient glowing effect
                    const glowBorderClass = type === 'workout' ? 'border-primary/30' : (type === 'payment' ? 'border-emerald-500/30' : 'border-outline/30');
                    const glowBgClass = type === 'workout' ? 'bg-primary/5' : (type === 'payment' ? 'bg-emerald-500/5' : 'bg-surface-container/10');

                    // Force browser reflow to register initial transition state
                    itemDiv.offsetHeight;

                    // Trigger the sliding fade-in & glow
                    itemDiv.classList.remove('opacity-0', '-translate-y-4');
                    itemDiv.classList.add('opacity-100', 'translate-y-0', glowBorderClass, glowBgClass);

                    // Smoothly fade out the glow styling after 4 seconds
                    setTimeout(() => {
                        itemDiv.classList.remove(glowBorderClass, glowBgClass);
                    }, 4000);
                }
            }

            // Enforce limit of 30 elements, animating extra elements away smoothly
            const updatedItems = Array.from(container.querySelectorAll('.activity-item'));
            if (updatedItems.length > 30) {
                for (let j = 30; j < updatedItems.length; j++) {
                    const extraItem = updatedItems[j];
                    extraItem.classList.add('opacity-0', 'translate-y-4');
                    setTimeout(() => {
                        extraItem.remove();
                    }, 700);
                }
            }
        }

        // Start background polling
        setInterval(fetchDashboardStats, 10000);

        // ── Payment Gateway Kill-Switch Logic ──────────────────────────────
        let _paymentsEnabled = <?php echo $paymentsEnabled ? 'true' : 'false'; ?>;
        let _paymentToggleBusy = false;

        async function togglePaymentGateway() {
            if (_paymentToggleBusy) return;
            _paymentToggleBusy = true;

            const btn      = document.getElementById('payment-toggle-btn');
            const knob     = document.getElementById('payment-toggle-knob');
            const card     = document.getElementById('payment-toggle-card');
            const label    = document.getElementById('payment-toggle-status-label');
            const iconWrap = document.getElementById('payment-toggle-icon-wrap');
            const icon     = iconWrap.querySelector('span');
            const desc     = document.getElementById('payment-toggle-desc');

            // Optimistic UI – immediate feedback
            const willEnable = !_paymentsEnabled;

            btn.classList.add('opacity-60', 'cursor-not-allowed');
            btn.disabled = true;

            try {
                const res  = await fetch('api/toggle_payments.php', {
                    method:  'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body:    JSON.stringify({ payments_enabled: willEnable })
                });
                const data = await res.json();

                if (data.status !== 'success') throw new Error(data.message || 'Toggle failed');

                _paymentsEnabled = data.payments_enabled;

                // ── Animate the toggle switch ──
                if (_paymentsEnabled) {
                    btn.classList.replace('bg-slate-800', 'bg-primary');
                    knob.classList.replace('translate-x-1', 'translate-x-6');
                    card.className  = card.className.replace('bg-error-container/30 border-error/40', 'bg-primary/5 border-primary/30');
                    label.textContent = 'Active';
                    label.className   = label.className.replace('text-error', 'text-primary');
                    iconWrap.className = iconWrap.className.replace('bg-error/20 text-error', 'bg-primary/20 text-primary');
                    icon.textContent  = 'payments';
                    desc.textContent  = 'All Paystack flows are live. Users can subscribe and upgrade.';
                } else {
                    btn.classList.replace('bg-primary', 'bg-slate-800');
                    knob.classList.replace('translate-x-6', 'translate-x-1');
                    card.className  = card.className.replace('bg-primary/5 border-primary/30', 'bg-error-container/30 border-error/40');
                    label.textContent = 'Paused';
                    label.className   = label.className.replace('text-primary', 'text-error');
                    iconWrap.className = iconWrap.className.replace('bg-primary/20 text-primary', 'bg-error/20 text-error');
                    icon.textContent  = 'money_off';
                    desc.textContent  = 'All payment flows are frozen. No charges or verifications will process.';
                }

                // Flash confirmation toast
                showToast(
                    _paymentsEnabled ? 'Payments enabled globally' : 'Payments paused globally',
                    _paymentsEnabled ? '#13ec13' : '#ef4444',
                    _paymentsEnabled ? 'check_circle' : 'pause_circle'
                );

            } catch (err) {
                showToast('Toggle failed: ' + err.message, '#f59e0b', 'warning');
                console.error('Payment toggle error:', err);
            } finally {
                btn.classList.remove('opacity-60', 'cursor-not-allowed');
                btn.disabled = false;
                _paymentToggleBusy = false;
            }
        }

        function showToast(message, color, icon) {
            const existing = document.getElementById('fitrova-toast');
            if (existing) existing.remove();

            const toast = document.createElement('div');
            toast.id = 'fitrova-toast';
            toast.style.cssText = [
                'position:fixed', 'bottom:24px', 'right:24px', 'z-index:9999',
                'background:#0f172a', 'color:#f8faf8',
                'padding:14px 20px', 'border-radius:16px',
                'font-family:Manrope,sans-serif', 'font-size:13px', 'font-weight:700',
                `border-left:4px solid ${color}`,
                'box-shadow:0 8px 32px rgba(0,0,0,0.25)',
                'transform:translateY(80px)', 'opacity:0',
                'transition:all 0.35s cubic-bezier(0.34,1.56,0.64,1)'
            ].join(';');
            const ic = document.createElement('span');
            ic.className = 'material-symbols-outlined';
            ic.style.cssText = 'font-size:20px;vertical-align:middle;margin-right:8px;color:' + color;
            ic.textContent = icon || 'info';
            toast.appendChild(ic);
            toast.appendChild(document.createTextNode(message));
            document.body.appendChild(toast);

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    toast.style.transform = 'translateY(0)';
                    toast.style.opacity   = '1';
                });
            });

            setTimeout(() => {
                toast.style.transform = 'translateY(80px)';
                toast.style.opacity   = '0';
                setTimeout(() => toast.remove(), 400);
            }, 3500);
        }
        // ── End Kill-Switch Logic ──────────────────────────────────────────

        // Functional Quick Actions implementation
        function openBroadcastModal() {
            document.getElementById('broadcastModal').classList.remove('hidden');
        }

        function closeBroadcastModal() {
            document.getElementById('broadcastModal').classList.add('hidden');
        }

        function sendBroadcast(event) {
            event.preventDefault();
            const message = document.getElementById('broadcastMessageInput').value;
            if (!message.trim()) return;

            const submitBtn = document.getElementById('broadcastSubmitBtn');
            const originalText = submitBtn.textContent;
            submitBtn.textContent = 'BROADCASTING...';
            submitBtn.disabled = true;

            fetch('api/send_broadcast.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ message: message })
            })
            .then(response => response.json())
            .then(data => {
                if (data.status === 'success') {
                    submitBtn.textContent = 'MESSAGE SENT!';
                    submitBtn.className = 'flex-1 bg-green-500 text-white font-bold py-4 rounded-2xl text-sm transition-all duration-300';
                    
                    setTimeout(() => {
                        closeBroadcastModal();
                        document.getElementById('broadcastMessageInput').value = '';
                        submitBtn.textContent = originalText;
                        submitBtn.disabled = false;
                        submitBtn.className = 'flex-1 bg-primary text-on-primary font-bold py-4 rounded-2xl text-sm hover:bg-primary-fixed transition-colors shadow-lg shadow-primary/20 uppercase tracking-widest';
                        alert('Broadcast sent: "' + message + '" has been pushed to ' + data.recipient_count + ' users successfully!');
                    }, 1000);
                } else {
                    throw new Error(data.message || 'Unknown error');
                }
            })
            .catch(error => {
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
                alert('Failed to send broadcast: ' + error.message);
            });
        }

        function exportFinancials() {
            window.location.href = 'api/export_financials.php';
        }
    </script>

    <!-- Broadcast Modal Component -->
    <div id="broadcastModal" class="fixed inset-0 bg-on-background/60 backdrop-blur-sm z-[100] hidden flex items-center justify-center p-6 transition-all duration-300">
        <div class="bg-surface-bright w-full max-w-xl p-8 rounded-[2.5rem] shadow-2xl border border-outline/10 relative">
            <button onclick="closeBroadcastModal()" class="absolute top-6 right-6 text-on-surface-variant hover:text-on-surface">
                <span class="material-symbols-outlined text-2xl">close</span>
            </button>
            <h3 class="font-display text-2xl font-extrabold text-on-surface mb-6 flex items-center gap-2">
                <span class="material-symbols-outlined text-primary text-2xl">campaign</span>
                Broadcast Message
            </h3>
            <form onsubmit="sendBroadcast(event)" class="space-y-5">
                <div>
                    <label class="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant block mb-2">Message Body</label>
                    <textarea id="broadcastMessageInput" required placeholder="Type the notification that will be pushed to all athlete apps..." rows="5" class="w-full bg-surface-container/50 border border-outline/30 rounded-2xl p-4 text-on-surface outline-none focus:ring-2 focus:ring-primary/50 text-sm font-body placeholder:text-on-surface-variant/40"></textarea>
                </div>
                <div class="flex gap-4 pt-6">
                    <button type="button" onclick="closeBroadcastModal()" class="flex-1 bg-surface-container text-on-surface font-bold py-4 rounded-2xl text-sm hover:bg-surface-container-high transition-colors">Cancel</button>
                    <button id="broadcastSubmitBtn" type="submit" class="flex-1 bg-primary text-on-primary font-bold py-4 rounded-2xl text-sm hover:bg-primary-fixed transition-colors shadow-lg shadow-primary/20 uppercase tracking-widest">SEND BROADCAST</button>
                </div>
            </form>
        </div>
    </div>
</body>
</html>
