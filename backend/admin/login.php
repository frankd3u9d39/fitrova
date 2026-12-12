<?php
// backend/admin/login.php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

// Redirect if already logged in
if (isset($_SESSION['admin_logged_in']) && $_SESSION['admin_logged_in'] === true) {
    header("Location: index.php");
    exit();
}

require_once __DIR__ . '/../config/db_config.php';

// Self-Heal Database Schema (Ensure tables and columns exist)
try {
    // If users table, payment_transactions table, user_challenges table, or user_connections table is missing, initialize the database tables and seed defaults
    $usersTable = $pdo->query("SHOW TABLES LIKE 'users'")->fetch();
    $paymentTable = $pdo->query("SHOW TABLES LIKE 'payment_transactions'")->fetch();
    $challengesTable = $pdo->query("SHOW TABLES LIKE 'user_challenges'")->fetch();
    $connectionsTable = $pdo->query("SHOW TABLES LIKE 'user_connections'")->fetch();
    if (!$usersTable || !$paymentTable || !$challengesTable || !$connectionsTable) {
        ob_start();
        require_once __DIR__ . '/../scripts/setup_production_db.php';
        ob_end_clean();
    }

    // Ensure the is_admin column exists
    $checkCol = $pdo->query("SHOW COLUMNS FROM users LIKE 'is_admin'")->fetch();
    if (!$checkCol) {
        $pdo->exec("ALTER TABLE users ADD COLUMN is_admin TINYINT(1) DEFAULT 0");
        $pdo->exec("UPDATE users SET is_admin = 1 WHERE email = 'admin@fitrova.com'");
    }
} catch (PDOException $e) {
    error_log("Self-healing failed in login.php: " . $e->getMessage());
}

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = trim($_POST['email'] ?? '');
    $password = $_POST['password'] ?? '';

    if (empty($email) || empty($password)) {
        $error = 'Please enter both your email and password.';
    } else {
        try {
            $stmt = $pdo->prepare("SELECT id, first_name, last_name, email, password_hash, is_admin FROM users WHERE email = ?");
            $stmt->execute([$email]);
            $user = $stmt->fetch();

            if ($user && password_verify($password, $user['password_hash'])) {
                if (isset($user['is_admin']) && (int) $user['is_admin'] === 1) {
                    // Authenticate and set session keys
                    $_SESSION['admin_logged_in'] = true;
                    $_SESSION['admin_email'] = $user['email'];
                    $_SESSION['admin_name'] = $user['first_name'] . ' ' . $user['last_name'];

                    header("Location: index.php");
                    exit();
                } else {
                    $error = 'Access denied. Administrator credentials required.';
                }
            } else {
                $error = 'Invalid email address or password.';
            }
        } catch (Exception $e) {
            $error = 'A database connection error occurred: ' . $e->getMessage();
        }
    }
}
?>
<?php require_once __DIR__ . '/includes/buffy.php'; ?>
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="utf-8" />
    <meta content="width=device-width, initial-scale=1.0" name="viewport" />
    <link rel="icon" type="image/png" href="favicon.png" />
    <title>Fitrova Admin - Sign in</title>
    <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet" />
    <?php echo buffy_mascot_css(); ?>
    <style>
        :root {
            --ink: #0B1F14;
            --muted: #64748b;
            --line: #e2e8f0;
            --primary: #13ec13;
        }

        * { margin: 0; padding: 0; box-sizing: border-box; }

        body {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.5rem;
            font-family: 'Manrope', sans-serif;
            color: var(--ink);
            overflow-x: hidden;
            /* soft pastel wash, like the reference */
            background:
                radial-gradient(60rem 36rem at 8% 12%, #d9f5e3 0%, rgba(217, 245, 227, 0) 60%),
                radial-gradient(50rem 34rem at 95% 8%, #ead9ff 0%, rgba(234, 217, 255, 0) 60%),
                radial-gradient(50rem 36rem at 92% 100%, #ffe3cf 0%, rgba(255, 227, 207, 0) 60%),
                radial-gradient(46rem 30rem at 0% 100%, #d6ecff 0%, rgba(214, 236, 255, 0) 60%),
                #f6f8f7;
        }

        .shell {
            width: 100%;
            max-width: 1040px;
            min-height: 600px;
            display: grid;
            grid-template-columns: 1.05fr 1fr;
            gap: 1rem;
            padding: 1rem;
            background: rgba(255, 255, 255, 0.72);
            border: 1px solid rgba(255, 255, 255, 0.9);
            border-radius: 2.25rem;
            box-shadow: 0 30px 80px -24px rgba(11, 31, 20, 0.28);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            animation: rise 0.7s cubic-bezier(0.16, 1, 0.3, 1) both;
        }

        @keyframes rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }

        /* ---- Left: the picture panel ---- */
        .hero {
            position: relative;
            border-radius: 1.75rem;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 1.75rem;
            color: #fff;
            background:
                radial-gradient(28rem 22rem at 70% 78%, rgba(19, 236, 19, 0.34) 0%, rgba(19, 236, 19, 0) 62%),
                radial-gradient(20rem 16rem at 12% 8%, rgba(120, 90, 255, 0.28) 0%, rgba(120, 90, 255, 0) 60%),
                linear-gradient(160deg, #0b1f14 0%, #06100a 100%);
        }

        .hero-top { display: flex; align-items: center; gap: .6rem; position: relative; z-index: 2; }
        .hero-top img { height: 34px; width: auto; }
        .hero-top span { font-weight: 800; font-size: 1.35rem; letter-spacing: -0.03em; }
        .hero-top b { color: var(--primary); }

        .hero-stage { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; }
        .hero-ring {
            position: absolute; width: 22rem; height: 22rem; border-radius: 50%;
            border: 1px solid rgba(255, 255, 255, 0.08);
            box-shadow: inset 0 0 80px rgba(19, 236, 19, 0.12), 0 0 90px rgba(19, 236, 19, 0.1);
        }
        .hero-ring.two { width: 28rem; height: 28rem; border-color: rgba(255, 255, 255, 0.05); box-shadow: none; }

        .hero-copy { position: relative; z-index: 2; }
        .hero-copy h2 { font-size: 1.6rem; font-weight: 800; letter-spacing: -0.03em; line-height: 1.15; }
        .hero-copy p { margin-top: .5rem; font-size: .85rem; color: rgba(255, 255, 255, 0.62); font-weight: 500; line-height: 1.5; max-width: 22rem; }

        /* ---- Right: the form ---- */
        .panel { display: flex; flex-direction: column; justify-content: center; padding: 1.5rem 2.75rem; }
        .panel-inner { width: 100%; max-width: 360px; margin: 0 auto; }

        .mobile-brand { display: none; align-items: center; justify-content: center; gap: .5rem; margin-bottom: 1.25rem; }
        .mobile-brand img { height: 30px; width: auto; }
        .mobile-brand span { font-weight: 800; font-size: 1.25rem; letter-spacing: -0.03em; }

        .panel h1 { font-size: 2rem; font-weight: 800; letter-spacing: -0.04em; text-align: center; line-height: 1.1; }
        .panel .sub { text-align: center; margin: .6rem 0 1.75rem; color: var(--muted); font-size: .85rem; font-weight: 500; }

        .error-banner {
            display: flex; align-items: center; gap: .65rem;
            background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c;
            border-radius: 1rem; padding: .8rem 1rem; margin-bottom: 1.1rem;
            font-size: .8rem; font-weight: 600; animation: shake .4s ease-in-out;
        }
        .error-banner .material-symbols-outlined { font-size: 1.2rem; flex-shrink: 0; }
        @keyframes shake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 75% { transform: translateX(6px) } }

        .field { position: relative; margin-bottom: .9rem; }
        .field .lead {
            position: absolute; left: 1.05rem; top: 50%; transform: translateY(-50%);
            color: #94a3b8; font-size: 1.2rem; pointer-events: none; transition: color .2s;
        }
        .field input {
            width: 100%; height: 3.4rem; padding: 0 3rem 0 2.9rem;
            background: #fff; border: 1px solid var(--line); border-radius: 999px;
            font: 600 .9rem 'Manrope', sans-serif; color: var(--ink); outline: none;
            transition: border-color .2s, box-shadow .2s;
        }
        .field input::placeholder { color: #a3aebd; font-weight: 500; }
        .field input:hover { border-color: #cbd5e1; }
        .field input:focus { border-color: #16a34a; box-shadow: 0 0 0 4px rgba(22, 163, 74, 0.12); }
        .field input:focus ~ .lead { color: #16a34a; }
        .reveal {
            position: absolute; right: .55rem; top: 50%; transform: translateY(-50%);
            width: 2.3rem; height: 2.3rem; border: 0; border-radius: 50%; background: transparent;
            color: #94a3b8; cursor: pointer; display: grid; place-items: center;
        }
        .reveal:hover { background: #f1f5f9; color: var(--ink); }
        .reveal .material-symbols-outlined { font-size: 1.2rem; }

        .btn-submit {
            width: 100%; height: 3.5rem; margin-top: 1.1rem; border: 0; border-radius: 999px;
            background: var(--ink); color: #fff; cursor: pointer;
            font: 800 .95rem 'Manrope', sans-serif; letter-spacing: .01em;
            display: flex; align-items: center; justify-content: space-between; padding: 0 .45rem 0 1.6rem;
            transition: transform .2s, box-shadow .2s, background .2s;
            box-shadow: 0 14px 26px -12px rgba(11, 31, 20, .7);
        }
        .btn-submit:hover { transform: translateY(-2px); background: #000; }
        .btn-submit:active { transform: translateY(0); }
        .btn-submit .badge {
            width: 2.6rem; height: 2.6rem; border-radius: 50%; background: var(--primary); color: var(--ink);
            display: grid; place-items: center; transition: transform .25s;
        }
        .btn-submit:hover .badge { transform: rotate(45deg); }
        .btn-submit .badge .material-symbols-outlined { font-size: 1.3rem; }

        .foot { margin-top: 1.6rem; text-align: center; font-size: .7rem; color: #94a3b8; font-weight: 600; letter-spacing: .04em; }
        .foot .material-symbols-outlined { font-size: .95rem; vertical-align: -3px; margin-right: .2rem; }

        @media (max-width: 860px) {
            body { padding: .75rem; align-items: flex-start; }
            .shell { grid-template-columns: 1fr; min-height: 0; border-radius: 1.75rem; margin-top: .5rem; }
            .hero { display: none; }
            .mobile-brand { display: flex; }
            .panel { padding: 1.25rem .75rem 1.5rem; }
            .panel h1 { font-size: 1.75rem; }
        }
    </style>
</head>

<body>
    <main class="shell">
        <!-- Left: picture panel with Buffy -->
        <section class="hero" aria-hidden="true">
            <div class="hero-top">
                <img src="logo-mark.png" alt="" />
                <span>Fitrova<b>.</b></span>
            </div>
            <div class="hero-stage">
                <div class="hero-ring two"></div>
                <div class="hero-ring"></div>
                <?php echo buffy_mascot(250); ?>
            </div>
            <div class="hero-copy">
                <h2>Everything your athletes do, in one place.</h2>
                <p>Track sign-ups, AI plans and payments, and keep the community running smoothly.</p>
            </div>
        </section>

        <!-- Right: the form -->
        <section class="panel">
            <div class="panel-inner">
                <div class="mobile-brand">
                    <img src="logo-mark.png" alt="" />
                    <span>Fitrova<b style="color:#16a34a">.</b></span>
                </div>

                <h1>Hello!<br />Welcome Back</h1>
                <p class="sub">Sign in to the Fitrova admin dashboard.</p>

                <?php if (!empty($error)): ?>
                    <div class="error-banner" role="alert">
                        <span class="material-symbols-outlined">error</span>
                        <div><?php echo htmlspecialchars($error); ?></div>
                    </div>
                <?php endif; ?>

                <form action="login.php" method="POST">
                    <div class="field">
                        <input id="email" name="email" type="email" placeholder="Enter Email" required
                            autocomplete="username" aria-label="Email"
                            value="<?php echo htmlspecialchars($_POST['email'] ?? ''); ?>" />
                        <span class="material-symbols-outlined lead">mail</span>
                    </div>

                    <div class="field">
                        <input id="password" name="password" type="password" placeholder="Password" required
                            autocomplete="current-password" aria-label="Password" />
                        <span class="material-symbols-outlined lead">lock</span>
                        <button class="reveal" type="button" id="reveal" aria-label="Show password">
                            <span class="material-symbols-outlined">visibility</span>
                        </button>
                    </div>

                    <button class="btn-submit" type="submit">
                        <span>Sign In</span>
                        <span class="badge"><span class="material-symbols-outlined">arrow_forward</span></span>
                    </button>
                </form>

                <p class="foot"><span class="material-symbols-outlined">verified_user</span>Secure admin portal &bull; Fitrova &copy; 2026</p>
            </div>
        </section>
    </main>

    <script>
        // Show / hide the password
        (function () {
            var btn = document.getElementById('reveal');
            var input = document.getElementById('password');
            btn.addEventListener('click', function () {
                var show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
                btn.firstElementChild.textContent = show ? 'visibility_off' : 'visibility';
            });
        })();
    </script>
</body>

</html>
