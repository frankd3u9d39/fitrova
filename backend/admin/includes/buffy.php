<?php
// Buffy, the Fitrova mascot, for the admin panel.
// The artwork is the app's own mascot (AnimatedMascot.tsx) captured as layered SVG; the movement here is CSS
// (head sway, blinking, eyes drifting, hands floating) so it works without the React app.
// Usage: echo buffy_mascot(56);
function buffy_mascot(int $size = 56): string {
    static $n = 0;
    $n++;
    $html = <<<'BUFFY'
<div class="bf" style="--bf:{SIZE}px" aria-hidden="true"><div class="bf-l bf-fig"><div class="bf-l bf-shadow"><svg viewBox="0 0 810 965"><defs><linearGradient x1="0.1" y1="0" x2="0.9" y2="1" id="head@@"><stop offset="0" stop-color="#8BFF8B"></stop><stop offset="0.35" stop-color="#2FF02F"></stop><stop offset="1" stop-color="#0FB80F"></stop></linearGradient><linearGradient x1="0" y1="0" x2="0" y2="1" id="body@@"><stop offset="0" stop-color="#1FD81F"></stop><stop offset="0.5" stop-color="#2FF02F"></stop><stop offset="1" stop-color="#10BC10"></stop></linearGradient><radialGradient cx="0.35" cy="0.3" r="0.85" id="hand@@"><stop offset="0" stop-color="#8BFF8B"></stop><stop offset="0.5" stop-color="#26EC26"></stop><stop offset="1" stop-color="#0FB20F"></stop></radialGradient><linearGradient x1="0" y1="0" x2="0" y2="1" id="face@@"><stop offset="0" stop-color="#22223A"></stop><stop offset="1" stop-color="#0B0B14"></stop></linearGradient><linearGradient x1="0" y1="0" x2="1" y2="1" id="ear@@"><stop offset="0" stop-color="#3C3C58"></stop><stop offset="1" stop-color="#15151F"></stop></linearGradient><radialGradient cx="0.5" cy="0.45" r="0.55" id="sclera@@"><stop offset="0.6" stop-color="#FFFFFF"></stop><stop offset="1" stop-color="#D5E2EE"></stop></radialGradient><radialGradient cx="0.5" cy="0.5" r="0.5" id="shadow@@"><stop offset="0" stop-color="#0B2A0B" stop-opacity="0.32"></stop><stop offset="0.7" stop-color="#0B2A0B" stop-opacity="0.1"></stop><stop offset="1" stop-color="#0B2A0B" stop-opacity="0"></stop></radialGradient><radialGradient cx="0.5" cy="0.5" r="0.5" id="contact@@"><stop offset="0" stop-color="#053005" stop-opacity="0.55"></stop><stop offset="1" stop-color="#053005" stop-opacity="0"></stop></radialGradient><clipPath id="clipTorso@@"><rect x="480" y="700" width="360" height="266"></rect></clipPath><clipPath id="clipLegL@@"><rect x="480" y="960" width="176" height="120"></rect></clipPath><clipPath id="clipLegR@@"><rect x="656" y="960" width="184" height="120"></rect></clipPath><clipPath id="clipFace@@"><rect x="362" y="272" width="586" height="458" rx="185"></rect></clipPath></defs><g transform="translate(-250 -105)"><ellipse cx="655" cy="1046" rx="290" ry="46" fill="url(#shadow@@)"></ellipse></g></svg></div><div class="bf-l bf-body"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><path d="M528 960 C528 840 570 730 656 730 C742 730 785 840 785 960 C785 1010 760 1038 728 1038 C695 1038 690 1000 675 975 C668 962 645 962 637 975 C622 1000 618 1038 585 1038 C550 1038 528 1010 528 960 Z" fill="url(#body@@)"></path><path d="M588 860 C590 830 612 800 640 792" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="14" stroke-linecap="round" fill="none"></path><ellipse cx="656" cy="812" rx="150" ry="34" fill="url(#contact@@)"></ellipse></g></svg></div><div class="bf-l bf-head"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><rect x="253" y="472" width="62" height="128" rx="28" fill="url(#ear@@)"></rect><rect x="1000" y="472" width="57" height="128" rx="28" fill="url(#ear@@)"></rect><rect x="262" y="486" width="14" height="100" rx="7" fill="#FFFFFF" opacity="0.12"></rect><path d="M300 560 C300 380 400 300 560 235 L850 112 C890 100 925 110 912 135 L880 195 C872 220 880 240 910 270 C975 330 1008 420 1008 560 L1008 640 C1008 740 920 795 810 795 L500 795 C380 795 300 720 300 600 Z" fill="url(#head@@)"></path><path d="M322 540 C322 420 372 350 450 312" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="16" stroke-linecap="round" fill="none"></path><path d="M585 236 L840 128" stroke="#FFFFFF" stroke-opacity="0.4" stroke-width="10" stroke-linecap="round" fill="none"></path><path d="M330 700 C400 780 480 795 560 795 L810 795 C900 795 980 740 1005 640 C960 720 880 740 800 740 L520 740 C440 740 380 720 330 700 Z" fill="#0A9E0A" opacity="0.55"></path><rect x="362" y="272" width="586" height="458" rx="185" fill="url(#face@@)"></rect><g clip-path="url(#clipFace@@)"><path d="M340 260 L640 260 L400 560 L340 560 Z" fill="#FFFFFF" opacity="0.07"></path><path d="M380 700 C560 640 760 640 940 700 L940 740 L380 740 Z" fill="#22E822" opacity="0.08"></path></g><rect x="362" y="272" width="586" height="458" rx="185" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="6"></rect></g></svg><div class="bf-l bf-cheeks"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><ellipse cx="444" cy="598" rx="38" ry="20" fill="#FF7AA2"></ellipse><ellipse cx="866" cy="598" rx="38" ry="20" fill="#FF7AA2"></ellipse></g></svg></div><div class="bf-l bf-eyes"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><circle cx="508" cy="532" r="60" fill="url(#sclera@@)"/><circle cx="803" cy="532" r="60" fill="url(#sclera@@)"/></g></svg></div><div class="bf-l bf-pupils"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><circle cx="508" cy="535" r="31" fill="#0A0A12"/><circle cx="508" cy="535" r="24" fill="#1A1A2C"/><circle cx="497" cy="522" r="10" fill="#FFFFFF"/><circle cx="518" cy="549" r="4.5" fill="#FFFFFF" opacity="0.85"/><circle cx="803" cy="535" r="31" fill="#0A0A12"/><circle cx="803" cy="535" r="24" fill="#1A1A2C"/><circle cx="792" cy="522" r="10" fill="#FFFFFF"/><circle cx="813" cy="549" r="4.5" fill="#FFFFFF" opacity="0.85"/></g></svg></div><div class="bf-l bf-mouth"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><path d="M625 560 H687 C687 580 670 592 656 592 C640 592 625 580 625 560 Z" fill="#FFFFFF"/></g></svg></div></div><div class="bf-l bf-hand bf-hl"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><ellipse cx="460" cy="1002" rx="44" ry="9" fill="#0B2A0B" opacity="0"></ellipse><ellipse cx="460" cy="916" rx="48" ry="78" fill="url(#hand@@)"></ellipse><ellipse cx="498" cy="900" rx="17" ry="27" fill="url(#hand@@)"></ellipse><ellipse cx="446" cy="876" rx="11" ry="30" fill="#FFFFFF" opacity="0.3"></ellipse></g></svg></div><div class="bf-l bf-hand bf-hr"><svg viewBox="0 0 810 965"><g transform="translate(-250 -105)"><ellipse cx="850" cy="1002" rx="44" ry="9" fill="#0B2A0B" opacity="0"></ellipse><ellipse cx="850" cy="916" rx="48" ry="78" fill="url(#hand@@)"></ellipse><ellipse cx="812" cy="900" rx="17" ry="27" fill="url(#hand@@)"></ellipse><ellipse cx="864" cy="876" rx="11" ry="30" fill="#FFFFFF" opacity="0.3"></ellipse></g></svg></div></div></div>
BUFFY;
    $html = str_replace('@@', 'i' . $n, $html);
    $html = str_replace('{SIZE}', (string)$size, $html);
    return $html;
}

// CSS for the mascot (print once per page, inside <head> or anywhere in <body>).
function buffy_mascot_css(): string {
    static $done = false;
    if ($done) return '';
    $done = true;
    return <<<'CSS'
<style>
.bf { position: relative; display: inline-block; flex-shrink: 0; width: var(--bf); height: calc(var(--bf) * 965 / 810); pointer-events: none; }
.bf-l { position: absolute; inset: 0; }
.bf svg { display: block; width: 100%; height: 100%; overflow: visible; }
.bf-fig { animation: bf-sway 6s ease-in-out infinite; transform-origin: 50% 96%; }
.bf-head { animation: bf-head 5s ease-in-out infinite; transform-origin: 50% 62%; }
.bf-eyes, .bf-pupils { animation: bf-blink 4.6s infinite; transform-origin: 50% 44%; }
.bf-pupils { animation: bf-blink 4.6s infinite, bf-gaze 7s ease-in-out infinite; }
.bf-cheeks { opacity: .45; }
.bf-hl { animation: bf-hand-l 3.8s ease-in-out infinite; transform-origin: 56% 90%; }
.bf-hr { animation: bf-hand-r 4.3s ease-in-out infinite; transform-origin: 44% 90%; }
.bf-shadow { animation: bf-shadow 6s ease-in-out infinite; transform-origin: 50% 96%; }
@keyframes bf-sway { 0%,100% { transform: translateX(-1.2%) } 50% { transform: translateX(1.2%) } }
@keyframes bf-head { 0%,100% { transform: rotate(-2.2deg) translateY(0) } 50% { transform: rotate(2.2deg) translateY(-.8%) } }
@keyframes bf-blink { 0%,92%,100% { transform: scaleY(1) } 95% { transform: scaleY(.08) } }
@keyframes bf-gaze { 0%,100% { translate: 0 0 } 25% { translate: 1.6% 0 } 60% { translate: -1.6% .6% } 80% { translate: .4% -.5% } }
@keyframes bf-hand-l { 0%,100% { transform: translateY(0) rotate(0) } 50% { transform: translateY(-3.5%) rotate(-5deg) } }
@keyframes bf-hand-r { 0%,100% { transform: translateY(-2%) rotate(0) } 50% { transform: translateY(1.5%) rotate(5deg) } }
@keyframes bf-shadow { 0%,100% { transform: scaleX(1) } 50% { transform: scaleX(.94) } }
@media (prefers-reduced-motion: reduce) { .bf-l { animation: none !important; } }
</style>
CSS;
}
