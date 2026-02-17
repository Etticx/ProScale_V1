// --- TAB LOGIC ---
function switchTab(tabName) {
    document.querySelectorAll('.nav-tab').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.getElementById(`tab-${tabName}`).classList.add('active');
}

// --- DOM Elements ---
const trafficSlider = document.getElementById('trafficSlider');
const cpuSlider = document.getElementById('cpuSlider');
const ramSlider = document.getElementById('ramSlider');
const lagSlider = document.getElementById('lagSlider');
const matrixTableBody = document.getElementById('matrixTableBody');
const defuzzCanvas = document.getElementById('defuzzCanvas');

// --- Math Functions ---
const grade = (x, a, b) => (x <= a) ? 0 : (x >= b) ? 1 : (x-a)/(b-a);
const zShape = (x, a, b) => (x <= a) ? 1 : (x >= b) ? 0 : (b-x)/(b-a);
const tri = (x, a, b, c) => Math.max(0, Math.min((x-a)/(b-a), (c-x)/(c-b)));

// --- CANVAS PLOTTER ---
class FuzzyPlotter {
    constructor(canvasId, min, max, color) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.min = min; this.max = max; this.color = color;
        this.canvas.width = this.canvas.clientWidth * 2;
        this.canvas.height = this.canvas.clientHeight * 2;
        this.ctx.scale(2, 2);
        this.w = this.canvas.clientWidth; this.h = this.canvas.clientHeight;
        this.sets = [];
    }
    addSet(name, points) { this.sets.push({ name, points }); }
    toX(val) { return ((val - this.min) / (this.max - this.min)) * this.w; }
    draw(currentVal) {
        const ctx = this.ctx; ctx.clearRect(0, 0, this.w, this.h);
        this.sets.forEach(set => {
            ctx.beginPath();
            set.points.forEach((p, i) => {
                const x = this.toX(p[0]); const y = this.h - (p[1] * this.h * 0.8);
                if(i===0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.lineWidth = 2; ctx.strokeStyle = '#333'; ctx.stroke();
            let cx = 0; set.points.forEach(p => cx += p[0]); cx = cx / set.points.length;
            ctx.fillStyle = '#666'; ctx.font = 'bold 10px JetBrains Mono'; ctx.textAlign = 'center';
            ctx.fillText(set.name, this.toX(cx), this.h - 5);
        });
        const x = this.toX(currentVal);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.h);
        ctx.lineWidth = 2; ctx.strokeStyle = this.color; ctx.stroke();
    }
    drawIntersection(val, membership) {
        if (membership <= 0.01) return;
        const ctx = this.ctx;
        const x = this.toX(val); const y = this.h - (membership * this.h * 0.8);
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = this.color; ctx.fill();
    }
}

// --- SETUP PLOTS (3x3x2x2) ---
const pTraffic = new FuzzyPlotter('trafficCanvas', 0, 4000, '#00f3ff');
pTraffic.addSet("LOW", [[0,1], [800,1], [1500,0]]);
pTraffic.addSet("MED", [[800,0], [1500,1], [2200,1], [3000,0]]);
pTraffic.addSet("HIGH", [[2200,0], [3000,1], [4000,1]]);

const pCpu = new FuzzyPlotter('cpuCanvas', 0, 100, '#bf00ff');
pCpu.addSet("LOW", [[0,1], [30,1], [50,0]]);
pCpu.addSet("MED", [[30,0], [50,1], [70,1], [85,0]]);
pCpu.addSet("HIGH", [[70,0], [85,1], [100,1]]);

const pRam = new FuzzyPlotter('ramCanvas', 0, 100, '#ffee00');
pRam.addSet("LOW", [[0,1], [60,1], [85,0]]);
pRam.addSet("HIGH", [[60,0], [85,1], [100,1]]);

const pLag = new FuzzyPlotter('lagCanvas', 0, 1500, '#ff00ff');
pLag.addSet("FAST", [[0,1], [300,1], [600,0]]);
pLag.addSet("SLOW", [[300,0], [600,1], [1500,1]]);

// --- RULE GENERATION LOGIC ---
const setsT = ['LOW', 'MED', 'HIGH'];
const setsC = ['LOW', 'MED', 'HIGH'];
const setsR = ['LOW', 'HIGH'];
const setsL = ['FAST', 'SLOW'];
const scores = { 'LOW':0, 'MED':1, 'HIGH':2, 'FAST':0, 'SLOW':2 };

let rulesKB = [];

function generateRules() {
    let id = 1;
    setsT.forEach(t => {
        setsC.forEach(c => {
            setsR.forEach(r => {
                setsL.forEach(l => {
                    let score = scores[t] + scores[c] + scores[r] + scores[l];
                    let result = "MAINTAIN";
                    let weight = 50;
                    let cls = "res-hold";

                    if (score <= 1) { 
                        result = "SCALE DOWN"; weight = 10; cls = "res-down"; 
                    } else if (score >= 6) { 
                        result = "EMERGENCY"; weight = 100; cls = "res-emerg";
                    } else if (score >= 4) { 
                        result = "SCALE UP"; weight = 80; cls = "res-up";
                    } else {
                        if (l === 'SLOW') { result = "SCALE UP"; weight = 75; cls = "res-up"; }
                        else { result = "MAINTAIN"; weight = 50; cls = "res-hold"; }
                    }

                    rulesKB.push({
                        id: id++, t, c, r, l,
                        res: result, weight, cls
                    });
                });
            });
        });
    });
    renderMatrix();
}

function renderMatrix() {
    let html = '';
    rulesKB.forEach(r => {
        const getTag = (val) => {
            let c = "";
            if (val === 'LOW') c = "tag-low"; else if (val === 'MED') c = "tag-med";
            else if (val === 'HIGH') c = "tag-high"; else if (val === 'FAST') c = "tag-fast";
            else if (val === 'SLOW') c = "tag-slow";
            return `<span class="tag ${c}">${val}</span>`;
        };
        html += `<tr id="row-${r.id}">
            <td>${r.id}</td><td>${getTag(r.t)}</td><td>${getTag(r.c)}</td>
            <td>${getTag(r.r)}</td><td>${getTag(r.l)}</td>
            <td class="${r.cls}" style="font-weight:bold">${r.res}</td>
        </tr>`;
    });
    matrixTableBody.innerHTML = html;
}

function log(msg, type="info") {
    const consoleDiv = document.getElementById('consoleLog');
    const now = new Date().toLocaleTimeString();
    const colorClass = type === "crit" ? "log-crit" : type === "warn" ? "log-warn" : type === "success" ? "log-success" : "log-info";
    if(consoleDiv.children.length > 20) consoleDiv.removeChild(consoleDiv.firstChild);
    const entry = document.createElement('div');
    entry.className = "log-entry";
    entry.innerHTML = `<span class="timestamp">[${now}]</span> <span class="${colorClass}">${msg}</span>`;
    consoleDiv.appendChild(entry);
    consoleDiv.scrollTop = consoleDiv.scrollHeight;
}

let lastAction = "";

// --- DEFUZZIFICATION VISUALIZER ---
function drawDefuzzification(levels, score) {
    const ctx = defuzzCanvas.getContext('2d');
    const w = defuzzCanvas.clientWidth;
    const h = defuzzCanvas.clientHeight;
    
    defuzzCanvas.width = w * 2;
    defuzzCanvas.height = h * 2;
    ctx.scale(2, 2);
    ctx.clearRect(0,0,w,h);

    // 1. Draw "Ghosts" (Faint outlines of all sets)
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#333';
    
    Object.keys(levels).forEach(key => {
        const set = levels[key];
        ctx.beginPath();
        set.points.forEach((p, i) => {
            const x = (p[0] / 100) * w;
            // Draw full height (1.0) geometry
            const y = h - (p[1] * h * 0.8) - 10;
            if(i===0) ctx.moveTo(x, h-10);
            else ctx.lineTo(x, y);
        });
        const lastP = set.points[set.points.length-1];
        ctx.lineTo((lastP[0]/100)*w, h-10);
        ctx.stroke();
    });
    ctx.setLineDash([]); 

    // 2. Draw Active Filled Area
    const gradient = ctx.createLinearGradient(0, h, 0, 0);
    gradient.addColorStop(0, "rgba(255, 160, 0, 0.2)"); // Bottom transparent-ish orange
    gradient.addColorStop(1, "rgba(255, 200, 50, 0.8)"); // Top solid gold

    Object.keys(levels).forEach(key => {
        const set = levels[key];
        const alpha = set.max;
        
        if (alpha > 0.01) {
            ctx.beginPath();
            
            const pts = set.points;
            const y_base = h - 10;
            const y_clip = h - (alpha * h * 0.8) - 10;
            const x_start = (pts[0][0]/100)*w;
            
            ctx.moveTo(x_start, y_base);
            
            if (pts.length === 3) {
                const x_peak = (pts[1][0]/100)*w;
                const x_end = (pts[2][0]/100)*w;
                
                // Interpolate X based on Y clip
                const x_left = x_start + (x_peak - x_start) * alpha;
                const x_right = x_end - (x_end - x_peak) * alpha;
                
                ctx.lineTo(x_left, y_clip);
                ctx.lineTo(x_right, y_clip);
                ctx.lineTo(x_end, y_base);
            } else {
                 // Fallback
                 pts.forEach((p, i) => {
                     const x = (p[0]/100)*w;
                     const y_orig = h - (p[1] * h * 0.8) - 10;
                     const y_draw = Math.max(y_orig, y_clip);
                     if(i===0) ctx.moveTo(x, y_base);
                     else ctx.lineTo(x, y_draw);
                 });
            }

            ctx.fillStyle = gradient;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#ffaa00';
            ctx.stroke();
        }
    });

    // 3. Centroid Line
    const cx = (score / 100) * w;
    ctx.beginPath();
    ctx.moveTo(cx, 10);
    ctx.lineTo(cx, h-5);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px Inter';
    ctx.textAlign = 'center';
    ctx.fillText(`COG: ${score.toFixed(1)}`, cx, 8);
}

// --- MAIN CALCULATION LOOP ---
function calculateSystem() {
    const tVal = parseInt(trafficSlider.value);
    const cVal = parseInt(cpuSlider.value);
    const rVal = parseInt(ramSlider.value);
    const lVal = parseInt(lagSlider.value);

    document.getElementById('trafficVal').innerText = tVal;
    document.getElementById('cpuVal').innerText = cVal;
    document.getElementById('ramVal').innerText = rVal;
    document.getElementById('lagVal').innerText = lVal;

    const mem = {
        t: { LOW: zShape(tVal, 800, 1500), MED: tri(tVal, 800, 1500, 3000), HIGH: grade(tVal, 2200, 3000) },
        c: { LOW: zShape(cVal, 30, 50), MED: tri(cVal, 30, 50, 85), HIGH: grade(cVal, 70, 85) },
        r: { LOW: zShape(rVal, 60, 85), HIGH: grade(rVal, 60, 85) },
        l: { FAST: zShape(lVal, 300, 600), SLOW: grade(lVal, 300, 600) }
    };

    pTraffic.draw(tVal); pTraffic.drawIntersection(tVal, mem.t.LOW); pTraffic.drawIntersection(tVal, mem.t.MED); pTraffic.drawIntersection(tVal, mem.t.HIGH);
    pCpu.draw(cVal); pCpu.drawIntersection(cVal, mem.c.LOW); pCpu.drawIntersection(cVal, mem.c.MED); pCpu.drawIntersection(cVal, mem.c.HIGH);
    pRam.draw(rVal); pRam.drawIntersection(rVal, mem.r.LOW); pRam.drawIntersection(rVal, mem.r.HIGH);
    pLag.draw(lVal); pLag.drawIntersection(lVal, mem.l.FAST); pLag.drawIntersection(lVal, mem.l.SLOW);

    // Aggregation Data - With Geometry Points [x, y]
    const aggLevels = {
        'SCALE DOWN': { max: 0, points: [[0,0], [10,1], [30,0]] },
        'MAINTAIN':   { max: 0, points: [[30,0], [50,1], [70,0]] },
        'SCALE UP':   { max: 0, points: [[60,0], [80,1], [100,0]] },
        'EMERGENCY':  { max: 0, points: [[85,0], [100,1], [115,0]] } 
    };

    let num = 0; let den = 0;
    document.querySelectorAll('.active-row').forEach(row => row.classList.remove('active-row'));

    rulesKB.forEach(rule => {
        const strength = Math.min(mem.t[rule.t], mem.c[rule.c], mem.r[rule.r], mem.l[rule.l]);
        if (strength > 0) {
            num += strength * rule.weight;
            den += strength;
            if(aggLevels[rule.res]) {
                aggLevels[rule.res].max = Math.max(aggLevels[rule.res].max, strength);
            }
            const row = document.getElementById(`row-${rule.id}`);
            if (row) { row.classList.add('active-row'); row.style.opacity = Math.max(0.5, strength); }
        }
    });

    const score = den > 0 ? num / den : 50;
    drawDefuzzification(aggLevels, score);

    const maxEmergStrength = aggLevels['EMERGENCY'].max;
    processDecision(score, maxEmergStrength);
}

function processDecision(score, emergStrength) {
    const circle = document.getElementById('decisionCircle');
    const txt = document.getElementById('actionText');
    const pill = document.getElementById('scalePill');
    
    let newAction = "HOLD";
    let color = "var(--neon-green)";
    
    if (emergStrength > 0.6 || score > 85) {
        newAction = "EMERGENCY"; color = "var(--neon-red)"; pill.innerText = "+10 SERVERS";
        circle.style.borderColor = color; circle.style.boxShadow = `0 0 50px ${color}`;
    } else if (score > 65) {
        newAction = "SCALE UP"; color = "var(--neon-orange)"; pill.innerText = "+2 SERVERS";
        circle.style.borderColor = color; circle.style.boxShadow = `0 0 30px ${color}`;
    } else if (score < 35) {
        newAction = "SCALE DOWN"; color = "var(--neon-blue)"; pill.innerText = "-1 SERVER";
        circle.style.borderColor = color; circle.style.boxShadow = `0 0 30px ${color}`;
    } else {
        newAction = "MAINTAIN"; color = "var(--neon-green)"; pill.innerText = "OPTIMAL";
        circle.style.borderColor = color; circle.style.boxShadow = `0 0 10px ${color}`;
    }

    txt.innerText = newAction;
    txt.style.backgroundImage = `linear-gradient(180deg, #fff, ${color})`;
    
    if (newAction !== lastAction) {
        log(`Decision: ${newAction} (Score: ${score.toFixed(1)})`, newAction === "EMERGENCY" ? "crit" : "info");
        lastAction = newAction;
    }
}

// --- SIMULATION ---
function simulateSpike() {
    log("SIMULATION STARTED...", "warn");
    switchTab('main');
    let t = 500; let c = 20; let r = 30; let l = 100;
    const interval = setInterval(() => {
        t += 100;
        if(t > 1500) c += 3; 
        if(t > 2500) { r += 2; l += 50; } 
        if (t > 3800) {
            clearInterval(interval);
            setTimeout(simulateRecovery, 1000);
        }
        c = Math.min(100, c); r = Math.min(100, r);
        updateSliders(t, c, r, l);
        calculateSystem();
    }, 50);
}

function simulateRecovery() {
    let t = 3800; let c = 85; let r = 80; let l = 800;
    const interval = setInterval(() => {
        c -= 5; r -= 4; l -= 100; t -= 150;
        if (c <= 30) clearInterval(interval);
        c = Math.max(20, c); r = Math.max(30, r); l = Math.max(50, l);
        updateSliders(t, c, r, l);
        calculateSystem();
    }, 100);
}

function updateSliders(t, c, r, l) {
    trafficSlider.value = t; cpuSlider.value = c; ramSlider.value = r; lagSlider.value = l;
}

[trafficSlider, cpuSlider, ramSlider, lagSlider].forEach(el => el.addEventListener('input', calculateSystem));

// Init
generateRules();
calculateSystem();
