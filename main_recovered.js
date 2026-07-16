document.addEventListener('DOMContentLoaded', () => {
    // ── State ──────────────────────────────────────────────────────────────────
    const state = {
        charts: { pointsTrend: null, pointsDistribution: null }
    };

    // ── DOM Elements ───────────────────────────────────────────────────────────
    const el = {
        navButtons:    document.querySelectorAll('.nav-btn'),
        tabPanes:      document.querySelectorAll('.tab-pane'),
        headerDate:    document.getElementById('header-date'),
        headerUsername:document.getElementById('header-username'),
        logoutBtn:     document.getElementById('logout-btn'),
        sidebarPts:    document.getElementById('sidebar-streak-val'),
        mobileMenuBtn: document.getElementById('mobile-menu-btn'),
        sidebar:       document.querySelector('.sidebar'),
        mobileOverlay: document.getElementById('mobile-overlay'),
        mobNavButtons: document.querySelectorAll('.mob-nav-btn'),
        mobLogoutBtn:  document.getElementById('mob-logout-btn'),
        // Dashboard bubbles
        dashPtsBubble:       document.getElementById('dash-total-pts-bubble'),
        dashCompletedBubble: document.getElementById('dash-completed-tasks-bubble'),
        dashPendingBubble:   document.getElementById('dash-pending-tasks-bubble'),
        dashProgressRing:    document.getElementById('dash-progress-ring'),
        dashProgressPct:     document.getElementById('dash-progress-pct'),
        dashPointsVal:       document.getElementById('dash-points-val'),
        dashCompletedVal:    document.getElementById('dash-completed-val'),
        dashRatioVal:        document.getElementById('dash-ratio-val'),
        dashPointsBigVal:    document.getElementById('dash-points-big-val'),
        dashTodayTasks:      document.getElementById('dash-today-tasks'),
        // Analytics
        kpiTotalPoints:    document.getElementById('kpi-total-points'),
        kpiCompletionRate: document.getElementById('kpi-completion-rate'),
        kpiRemainingTasks: document.getElementById('kpi-remaining-tasks'),
        topTasksList:      document.getElementById('top-tasks-list'),
    };

    // ── Helpers ────────────────────────────────────────────────────────────────
    const escapeHTML = str => String(str).replace(/[&<>'"]/g, t =>
        ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[t] || t));

    const todayName = () => {
        const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
        return days[new Date().getDay()];
    };

    // ── Rank System ────────────────────────────────────────────────────────────
    const RANKS = [
        { name: 'Beginner',     min: 0,    max: 99,   img: '/static/img/ranks/rank1.png', color: '#94a3b8', glow: 'rgba(148,163,184,0.3)' },
        { name: 'Novice',       min: 100,  max: 249,  img: '/static/img/ranks/rank2.png', color: '#60a5fa', glow: 'rgba(96,165,250,0.35)' },
        { name: 'Intermediate', min: 250,  max: 499,  img: '/static/img/ranks/rank3.png', color: '#34d399', glow: 'rgba(52,211,153,0.35)' },
        { name: 'Advanced',     min: 500,  max: 999,  img: '/static/img/ranks/rank4.png', color: '#fb923c', glow: 'rgba(251,146,60,0.4)'  },
        { name: 'Elite ⚡',    min: 1000, max: Infinity, img: '/static/img/ranks/rank5.png', color: '#fbbf24', glow: 'rgba(251,191,36,0.5)' }
    ];

    let _previousRankName = null;

    const updateRank = (totalPoints) => {
        const rank = RANKS.find(r => totalPoints >= r.min && totalPoints <= r.max) || RANKS[0];
        const nextRank = RANKS[RANKS.indexOf(rank) + 1];

        const img      = document.getElementById('rank-image');
        const glow     = document.getElementById('rank-glow');
        const badge    = document.getElementById('rank-tier-name');
        const bar      = document.getElementById('rank-progress-bar');
        const nextLabel= document.getElementById('rank-next-label');

        if (img) {
            const rankChanged = _previousRankName && _previousRankName !== rank.name;
            img.src = rank.img;
            img.style.filter = `drop-shadow(0 0 22px ${rank.glow}) saturate(1.1)`;
            if (rankChanged) {
                img.classList.remove('unlocked');
                void img.offsetWidth; // reflow to restart animation
                img.classList.add('unlocked');
            }
        }
        if (glow) glow.style.background = `radial-gradient(circle, ${rank.glow} 0%, transparent 70%)`;
        if (badge) {
            badge.textContent    = rank.name;
            badge.style.background   = rank.glow;
            badge.style.color        = rank.color;
            badge.style.borderColor  = rank.color + '55';
        }
        if (bar && nextRank) {
            const pct = Math.min(100, Math.round(((totalPoints - rank.min) / (nextRank.min - rank.min)) * 100));
            bar.style.width      = pct + '%';
            bar.style.background = `linear-gradient(90deg, ${rank.color}99, ${rank.color})`;
            bar.style.boxShadow  = `0 0 8px ${rank.color}88`;
        } else if (bar) {
            bar.style.width      = '100%';
            bar.style.background = `linear-gradient(90deg, ${rank.color}99, ${rank.color})`;
        }
        if (nextLabel) {
            nextLabel.textContent = nextRank
                ? `${nextRank.min - totalPoints} pts to ${nextRank.name}`
                : '🏆 Maximum Rank Achieved!';
            nextLabel.style.color = rank.color;
        }
        _previousRankName = rank.name;
    };


    // ── Date & Greeting ────────────────────────────────────────────────────────
    const initDate = () => {
        const now = new Date();
        const opts = { weekday:'long', month:'long', day:'numeric', year:'numeric' };
        el.headerDate.textContent = now.toLocaleDateString('en-US', opts);
        const hr = now.getHours();
        document.getElementById('welcome-title').textContent =
            hr < 12 ? 'Good Morning ☀️' : hr < 18 ? 'Good Afternoon 🌤️' : 'Good Evening 🌙';
    };

    // ── Auth ───────────────────────────────────────────────────────────────────
    const loadUserInfo = async () => {
        try {
            const res = await fetch('/api/auth/me');
            if (res.ok) {
                const user = await res.json();
                el.headerUsername.textContent = user.username;
            } else {
                window.location.href = '/login';
            }
        } catch { window.location.href = '/login'; }
    };

    el.logoutBtn?.addEventListener('click', async () => {
        if (!confirm('Sign out?')) return;
        const res = await fetch('/api/auth/logout', { method: 'POST' });
        if (res.ok) window.location.href = '/login';
    });

    el.mobLogoutBtn?.addEventListener('click', async () => {
        if (!confirm('Sign out?')) return;
        const res = await fetch('/api/auth/logout', { method: 'POST' });
        if (res.ok) window.location.href = '/login';
    });

    // ── Navigation ─────────────────────────────────────────────────────────────
    // Toggle sidebar drawer on mobile
    const toggleSidebar = () => {
        el.sidebar?.classList.toggle('open');
        el.mobileOverlay?.classList.toggle('show');
    };
    el.mobileMenuBtn?.addEventListener('click', toggleSidebar);
    el.mobileOverlay?.addEventListener('click', toggleSidebar);

    const switchTab = (tabId) => {
        // Update sidebar button active state
        el.navButtons.forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
        });
        // Update mobile bottom nav button active state
        el.mobNavButtons.forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
        });
        // Switch viewports
        el.tabPanes.forEach(pane => {
            pane.classList.toggle('active', pane.id === `tab-${tabId}`);
        });

        // Close sidebar if open
        el.sidebar?.classList.remove('open');
        el.mobileOverlay?.classList.remove('show');

        // Load correct tab contents
        if (tabId === 'analytics') loadAnalytics();
        if (tabId === 'dashboard') loadDashboard();
        if (tabId === 'tasks')     loadTasks();
    };

    el.navButtons.forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    el.mobNavButtons.forEach(btn => {
        if (btn.id !== 'mob-logout-btn') {
            btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
        }
    });

    // ── Dashboard ──────────────────────────────────────────────────────────────
    const loadDashboard = async () => {
        try {
            const res = await fetch('/api/tasks/points');
            if (!res.ok) return;
            const pts = await res.json();

            el.dashPtsBubble.textContent       = pts.total_points + ' XP';
            el.dashCompletedBubble.textContent  = pts.completed_tasks;
            el.dashPendingBubble.textContent    = pts.total_tasks - pts.completed_tasks;
            el.dashPointsVal.textContent        = pts.total_points;
            el.dashCompletedVal.textContent     = pts.completed_tasks;
            el.dashPointsBigVal.textContent     = pts.total_points;
            el.sidebarPts.textContent           = pts.total_points;

            // Update rank
            updateRank(pts.total_points);

            const pct = pts.total_tasks > 0
                ? Math.round((pts.completed_tasks / pts.total_tasks) * 100) : 0;
            el.dashRatioVal.textContent   = pct + '%';
            el.dashProgressPct.textContent = pct + '%';

            const r = el.dashProgressRing;
            const circ = 2 * Math.PI * r.r.baseVal.value;
            r.style.strokeDashoffset = circ - (pct / 100) * circ;

            await loadTodayTasks();
        } catch (err) { console.error('Dashboard error:', err); }
    };

    const loadTodayTasks = async () => {
        try {
            const res = await fetch('/api/tasks');
            if (!res.ok) return;
            const tasks = await res.json();
            const today = todayName();
            const todayTasks = tasks.filter(t => !t.completed && t.days.includes(today));

            if (todayTasks.length === 0) {
                el.dashTodayTasks.innerHTML = '<div class="no-events">No tasks scheduled for today! 🎉</div>';
                return;
            }
            el.dashTodayTasks.innerHTML = todayTasks.map(t => `
                <div class="event-mini-item" style="cursor:pointer;" onclick="window._dashToggle(${t.id}, ${t.points})">
                    <div class="event-mini-details">
                        <span class="event-mini-title">${escapeHTML(t.title)}</span>
                        <span class="event-mini-time" style="color:var(--warning)">${t.points} pts</span>
                    </div>
                    <div class="event-cat-dot" style="background:var(--primary-light); border-radius:50%; width:10px; height:10px;"></div>
                </div>
            `).join('');
        } catch (err) { console.error('Today tasks error:', err); }
    };

    window._dashToggle = async (id, points) => {
        try {
            const res = await fetch(`/api/tasks/${id}/complete`, { method: 'POST' });
            if (res.ok) {
                await loadDashboard();
                await loadTasks();
            }
        } catch (err) { console.error('Dash toggle error:', err); }
    };

    // ── Tasks ──────────────────────────────────────────────────────────────────
    let allTasks = [];
    let activeFilter = 'all';

    const loadTasks = async () => {
        try {
            const [tasksRes, ptsRes] = await Promise.all([
                fetch('/api/tasks'),
                fetch('/api/tasks/points')
            ]);
            if (tasksRes.ok && ptsRes.ok) {
                allTasks = await tasksRes.json();
                const pts = await ptsRes.json();
                document.getElementById('tasks-total-points').textContent  = pts.total_points + ' pts';
                document.getElementById('tasks-completed-count').textContent = pts.completed_tasks;
                document.getElementById('tasks-total-count').textContent    = pts.total_tasks;
                renderTaskList(activeFilter);
            }
        } catch (err) { console.error('Load tasks error:', err); }
    };

    const renderTaskList = filter => {
        const container = document.getElementById('task-list-container');
        const today = todayName();
        let filtered = allTasks;

        if (filter === 'today')     filtered = allTasks.filter(t => !t.completed && t.days.includes(today));
        if (filter === 'pending')   filtered = allTasks.filter(t => !t.completed);
        if (filter === 'completed') filtered = allTasks.filter(t =>  t.completed);

        if (filtered.length === 0) {
            const msgs = {
                all:'No tasks yet. Add your first task above!',
                today:`No tasks scheduled for ${today}.`,
                pending:'No pending tasks — great job!',
                completed:'No completed tasks yet.'
            };
            container.innerHTML = `<div class="no-tasks">${msgs[filter] || 'No tasks.'}</div>`;
            return;
        }

        container.innerHTML = filtered.map(t => `
            <div class="task-item ${t.completed ? 'completed' : ''}" data-id="${t.id}">
                <label class="task-checkbox-wrap">
                    <input type="checkbox" ${t.completed ? 'checked' : ''} onchange="window._toggleTask(${t.id}, this.checked, ${t.points})">
                    <div class="task-check-circle"><i data-lucide="check"></i></div>
                </label>
                <div class="task-body">
                    <span class="task-title">${escapeHTML(t.title)}</span>
                    ${t.description ? `<span class="task-desc">${escapeHTML(t.description)}</span>` : ''}
                    <div class="task-days-tags">
                        ${t.days.map(d => `<span class="day-tag ${d === today ? 'day-tag-today' : ''}">${d.slice(0,3)}</span>`).join('')}
                    </div>
                </div>
                <span class="task-points-badge ${t.completed ? 'earned' : ''}">
                    <i data-lucide="${t.completed ? 'check-circle' : 'star'}"></i>
                    ${t.points} pts
                </span>
                <button class="task-delete-btn" onclick="window._deleteTask(${t.id})" title="Delete">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
        `).join('');
        lucide.createIcons();
    };

    window._toggleTask = async (id, isChecked, points) => {
        const endpoint = isChecked
            ? `/api/tasks/${id}/complete`
            : `/api/tasks/${id}/uncomplete`;
        try {
            const res = await fetch(endpoint, { method: 'POST' });
            if (res.ok) {
                if (isChecked) {
                    const taskEl = document.querySelector(`.task-item[data-id="${id}"]`);
                    if (taskEl) {
                        const pop = document.createElement('span');
                        pop.className = 'points-popup';
                        pop.textContent = `+${points} pts`;
                        taskEl.appendChild(pop);
                        setTimeout(() => pop.remove(), 1300);
                    }
                }
                await loadTasks();
                // refresh dashboard sidebar pts
                const ptsRes = await fetch('/api/tasks/points');
                if (ptsRes.ok) {
                    const pts = await ptsRes.json();
                    el.sidebarPts.textContent = pts.total_points;
                }
            }
        } catch (err) { console.error('Toggle error:', err); }
    };

    window._deleteTask = async id => {
        if (!confirm('Delete this task?')) return;
        try {
            const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
            if (res.ok) await loadTasks();
        } catch (err) { console.error('Delete error:', err); }
    };

    // Day selector shortcuts
    const getTaskDayCheckboxes = () => document.querySelectorAll('input[name="task-days"]');
    document.getElementById('task-shortcut-all').addEventListener('click', () =>
        getTaskDayCheckboxes().forEach(c => c.checked = true));
    document.getElementById('task-shortcut-weekdays').addEventListener('click', () =>
        getTaskDayCheckboxes().forEach(c =>
            c.checked = ['Monday','Tuesday','Wednesday','Thursday','Friday'].includes(c.value)));
    document.getElementById('task-shortcut-weekend').addEventListener('click', () =>
        getTaskDayCheckboxes().forEach(c =>
            c.checked = ['Saturday','Sunday'].includes(c.value)));
    document.getElementById('task-shortcut-sunday-rest').addEventListener('click', () =>
        getTaskDayCheckboxes().forEach(c =>
            c.checked = c.value !== 'Sunday'));
    document.getElementById('task-shortcut-clear').addEventListener('click', () =>
        getTaskDayCheckboxes().forEach(c => c.checked = false));

    // Add Task form submit
    document.getElementById('add-task-form').addEventListener('submit', async e => {
        e.preventDefault();
        const title  = document.getElementById('task-title').value.trim();
        const points = parseInt(document.getElementById('task-points').value) || 10;
        const description = document.getElementById('task-description').value.trim();
        const days = Array.from(getTaskDayCheckboxes())
            .filter(c => c.checked).map(c => c.value);

        if (!title) return;

        try {
            const res = await fetch('/api/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, points, description, days })
            });
            if (res.ok) {
                e.target.reset();
                document.getElementById('task-points').value = 10;
                // Re-check all days by default after reset
                getTaskDayCheckboxes().forEach(c => c.checked = true);
                await loadTasks();
            }
        } catch (err) { console.error('Create task error:', err); }
    });

    // Filter tabs
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.getAttribute('data-filter');
            renderTaskList(activeFilter);
        });
    });

    // ── Analytics ──────────────────────────────────────────────────────────────
    const loadAnalytics = async () => {
        try {
            const res = await fetch('/api/analytics/tasks');
            if (!res.ok) return;
            const data = await res.json();

            el.kpiTotalPoints.textContent    = data.total_points + ' pts';
            el.kpiCompletionRate.textContent = data.completion_rate + '%';
            el.kpiRemainingTasks.textContent = data.pending_tasks;

            if (data.top_tasks.length === 0) {
                el.topTasksList.innerHTML = '<div class="no-tasks">No completed tasks yet. Keep going!</div>';
            } else {
                el.topTasksList.innerHTML = data.top_tasks.map(t => `
                    <div class="task-item completed" style="opacity:.9;">
                        <div class="task-check-circle" style="background:var(--success);border-color:var(--success);color:white;flex-shrink:0;">
                            <i data-lucide="check"></i>
                        </div>
                        <div class="task-body"><span class="task-title" style="text-decoration:none;color:var(--text-primary);">${escapeHTML(t.title)}</span></div>
                        <span class="task-points-badge earned"><i data-lucide="check-circle"></i> +${t.points} pts</span>
                    </div>
                `).join('');
                lucide.createIcons();
            }
            renderAnalyticsCharts(data);
        } catch (err) { console.error('Analytics error:', err); }
    };

    const renderAnalyticsCharts = data => {
        if (state.charts.pointsTrend) state.charts.pointsTrend.destroy();
        if (state.charts.pointsDistribution) state.charts.pointsDistribution.destroy();

        const font = { family: 'Plus Jakarta Sans', size: 11 };

        // Line chart — daily points
        const ctxLine = document.getElementById('pointsTrendChart').getContext('2d');
        state.charts.pointsTrend = new Chart(ctxLine, {
            type: 'line',
            data: {
                labels: data.day_labels,
                datasets: [
                    {
                        label: 'XP Points',
                        data: data.points_per_day,
                        borderColor: '#fbbf24',
                        backgroundColor: 'rgba(245,158,11,0.12)',
                        borderWidth: 3, tension: 0.35, fill: true,
                        pointBackgroundColor: '#fbbf24',
                        pointHoverRadius: 6
                    },
                    {
                        label: 'Tasks Done',
                        data: data.tasks_per_day,
                        borderColor: '#10b981',
                        backgroundColor: 'rgba(16,185,129,0.05)',
                        borderWidth: 2, borderDash: [5,5], tension: 0.35, fill: false,
                        pointBackgroundColor: '#10b981',
                        yAxisID: 'yTasks'
                    }
                ]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { labels: { color:'#94a3b8', font } } },
                scales: {
                    x: { grid:{color:'rgba(255,255,255,0.04)'}, ticks:{color:'#94a3b8',font} },
                    y: { grid:{color:'rgba(255,255,255,0.04)'}, ticks:{color:'#94a3b8',font},
                         title:{display:true,text:'Points',color:'#94a3b8'} },
                    yTasks: { position:'right', grid:{drawOnChartArea:false},
                              ticks:{color:'#94a3b8',font},
                              title:{display:true,text:'Tasks',color:'#94a3b8'}, suggestedMax:5 }
                }
            }
        });

        // Doughnut chart — priority breakdown
        const ctxDonut = document.getElementById('pointsDistributionChart').getContext('2d');
        state.charts.pointsDistribution = new Chart(ctxDonut, {
            type: 'doughnut',
            data: {
                labels: data.points_distribution.labels,
                datasets: [{
                    data: data.points_distribution.values,
                    backgroundColor: ['rgba(239,68,68,0.7)','rgba(245,158,11,0.7)','rgba(16,185,129,0.7)'],
                    borderColor: ['#ef4444','#f59e0b','#10b981'],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, cutout: '65%',
                plugins: { legend: { position:'bottom', labels:{color:'#94a3b8',font} } }
            }
        });
    };

    // ── Init ───────────────────────────────────────────────────────────────────
    initDate();
    loadUserInfo();
    loadDashboard();
    loadTasks();
    lucide.createIcons();
});

