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
    window.editTask = async (taskId, currentTitle) => {
        let newTitle = prompt("Edit Task Name:", currentTitle);
        if (newTitle && newTitle.trim() !== "" && newTitle !== currentTitle) {
            try {
                const res = await fetch(`/api/tasks/${taskId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title: newTitle.trim() })
                });
                if (res.ok) {
                    window.loadSheetData();
                }
            } catch(err) { console.error("Error editing task", err); }
        }
    };
    
    const escapeHTML = str => String(str).replace(/[&<>'"]/g, t =>
        ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[t] || t));

    const todayName = () => {
        const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
        return days[new Date().getDay()];
    };

    // ── Rank System ────────────────────────────────────────────────────────────
    const RANKS = [
        { name: 'Beginner',     min: 0,   max: 19,  img: '/static/images/hero0.png', color: '#94a3b8', glow: 'rgba(148,163,184,0.3)' },
        { name: 'Novice',       min: 20,  max: 39,  img: '/static/images/hero1.png', color: '#60a5fa', glow: 'rgba(96,165,250,0.35)' },
        { name: 'Intermediate', min: 40,  max: 59,  img: '/static/images/hero2.png', color: '#34d399', glow: 'rgba(52,211,153,0.35)' },
        { name: 'Advanced',     min: 60,  max: 79,  img: '/static/images/hero3.png', color: '#fb923c', glow: 'rgba(251,146,60,0.4)'  },
        { name: 'Elite ⚡',    min: 80,  max: Infinity, img: '/static/images/hero4.png', color: '#fbbf24', glow: 'rgba(251,191,36,0.5)' }
    ];

    let _previousRankName = null;

    const updateRank = (pctProgress) => {
        const rank = RANKS.find(r => pctProgress >= r.min && pctProgress <= r.max) || RANKS[0];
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
            const pct = Math.min(100, Math.round(((pctProgress - rank.min) / (nextRank.min - rank.min)) * 100));
            bar.style.width      = pct + '%';
            bar.style.background = `linear-gradient(90deg, ${rank.color}99, ${rank.color})`;
            bar.style.boxShadow  = `0 0 8px ${rank.color}88`;
        } else if (bar) {
            bar.style.width      = '100%';
            bar.style.background = `linear-gradient(90deg, ${rank.color}99, ${rank.color})`;
        }
        if (nextLabel) {
            nextLabel.textContent = nextRank
                ? `${Math.ceil(nextRank.min - pctProgress)}% to ${nextRank.name}`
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

    // ── Update Header Date & Time ──────────────────────────────────────────────
    const updateHeaderTime = () => {
        if (!el.headerDate) return;
        const now = new Date();
        const options = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true };
        el.headerDate.textContent = now.toLocaleString('en-US', options);
    };
    updateHeaderTime();
    setInterval(updateHeaderTime, 60000); // Update every minute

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
        if (tabId === 'dashboard')   loadDashboard();
        if (tabId === 'tasks')       loadTasks();
        if (tabId === 'spreadsheet') window.loadSheetData?.();
        if (tabId === 'analysis') {
            window.loadSheetData?.();
            loadAnalytics();
        }
        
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
            let todayObj = new Date();
            let monthStr = `${todayObj.getFullYear()}-${String(todayObj.getMonth()+1).padStart(2,'0')}`;
            const compRes = await fetch(`/api/completions?month=${monthStr}`);
            const tasksRes = await fetch('/api/tasks');
            
            if (!compRes.ok || !tasksRes.ok) return;

            let completions = await compRes.json();
            let tasks = await tasksRes.json();
            
            let daysElapsed = todayObj.getDate(); 
            let totalPossible = tasks.length * daysElapsed;
            let totalCompleted = completions.length;
            let overallPct = totalPossible > 0 ? Math.round((totalCompleted / totalPossible) * 100) : 0;
            
            let totalPoints = 0;
            completions.forEach(c => {
                let task = tasks.find(t => t.id === c.task_id);
                if (task) totalPoints += task.points;
            });
            
            let pending = totalPossible - totalCompleted;

            el.dashPtsBubble.textContent       = totalPoints + ' XP';
            el.dashCompletedBubble.textContent  = totalCompleted;
            el.dashPendingBubble.textContent    = pending >= 0 ? pending : 0;
            el.dashPointsVal.textContent        = totalPoints;
            el.dashCompletedVal.textContent     = totalCompleted;
            el.sidebarPts.textContent           = totalPoints;

            el.dashRatioVal.textContent   = overallPct + '%';
            el.dashProgressPct.textContent = overallPct + '%';

            const r = el.dashProgressRing;
            if (r) {
                const circ = 2 * Math.PI * r.r.baseVal.value;
                r.style.strokeDashoffset = circ - (overallPct / 100) * circ;
            }

            const progressBigVal = document.getElementById('dash-progress-big-val');
            if (progressBigVal) progressBigVal.textContent = overallPct + '%';

            // Update rank pts val
            const rankPtsVal = document.getElementById('dash-points-big-val');
            if (rankPtsVal) rankPtsVal.textContent = totalPoints;

            updateRank(overallPct);
            renderTodayTasks(tasks);

        } catch (err) { console.error('Dashboard error:', err); }
    };

    // ── Today's Focus Panel (Dashboard right column) ────────────────────────────
    const renderTodayTasks = (tasks) => {
        const container = document.getElementById('dash-today-tasks');
        if (!container) return;
        const today = todayName();
        const todayTasks = tasks.filter(t => t.days.includes(today)).slice(0, 6);
        if (todayTasks.length === 0) {
            container.innerHTML = `<div style="color:var(--text-muted); font-size:13px; text-align:center; padding:14px 0;">No tasks scheduled for today 🎉</div>`;
            return;
        }
        container.innerHTML = todayTasks.map(t => `
            <div style="display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05);">
                <div style="width:20px; height:20px; border-radius:50%; border:2px solid ${t.completed ? 'var(--success)' : 'rgba(255,255,255,0.15)'}; background:${t.completed ? 'var(--success)' : 'transparent'}; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                    ${t.completed ? '<svg width="10" height="10" viewBox="0 0 12 12"><polyline points="2,6 5,9 10,3" stroke="white" stroke-width="2" fill="none" stroke-linecap="round"/></svg>' : ''}
                </div>
                <span style="font-size:13px; font-weight:500; color:${t.completed ? 'var(--text-muted)' : 'var(--text-primary)'}; ${t.completed ? 'text-decoration:line-through;' : ''}; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(t.title)}</span>
                <span style="font-size:11px; color:var(--warning); font-weight:700;">${t.points}pt</span>
            </div>
        `).join('');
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

    // ── Spotify Widget Playlist Logic ──────────────────────────────────────────
    const spotifySelect = document.getElementById('spotify-playlist-select');
    const addSpotifyBtn = document.getElementById('add-spotify-btn');
    const spotifyIframe = document.getElementById('spotify-iframe');

    const defaultPlaylists = [
        { name: 'Lofi Girl', url: 'https://open.spotify.com/embed/playlist/3W6Wa2IwRnUCAyV8wMSjUy?utm_source=generator&theme=0&compact=1' }
    ];

    let savedPlaylists = JSON.parse(localStorage.getItem('spotifyPlaylists')) || defaultPlaylists;

    const renderSpotifyPlaylists = () => {
        if (!spotifySelect) return;
        spotifySelect.innerHTML = savedPlaylists.map((p, index) => 
            `<option value="${index}">${escapeHTML(p.name)}</option>`
        ).join('');
        
        let lastSelected = localStorage.getItem('spotifyLastSelected') || 0;
        if (lastSelected >= savedPlaylists.length) lastSelected = 0;
        spotifySelect.value = lastSelected;
        
        if (savedPlaylists[lastSelected] && spotifyIframe) {
            spotifyIframe.src = savedPlaylists[lastSelected].url;
        }
    };

    if (spotifySelect) {
        spotifySelect.addEventListener('change', (e) => {
            const index = e.target.value;
            localStorage.setItem('spotifyLastSelected', index);
            if (savedPlaylists[index] && spotifyIframe) {
                spotifyIframe.src = savedPlaylists[index].url;
            }
        });
    }

    const deleteSpotifyBtn = document.getElementById('delete-spotify-btn');
    if (deleteSpotifyBtn) {
        deleteSpotifyBtn.addEventListener('click', () => {
            const index = parseInt(spotifySelect.value);
            if (isNaN(index)) return;
            if (savedPlaylists.length === 1) {
                alert('Cannot delete the last playlist.');
                return;
            }
            if (confirm('Delete this playlist from your widget?')) {
                savedPlaylists.splice(index, 1);
                localStorage.setItem('spotifyPlaylists', JSON.stringify(savedPlaylists));
                localStorage.setItem('spotifyLastSelected', 0);
                renderSpotifyPlaylists();
            }
        });
    }

    const spotifyImportModal = document.getElementById('spotify-import-modal');
    const spotifyImportName = document.getElementById('spotify-import-name');
    const spotifyImportUrl = document.getElementById('spotify-import-url');
    const spotifyImportCancel = document.getElementById('spotify-import-cancel');
    const spotifyImportSave = document.getElementById('spotify-import-save');

    if (addSpotifyBtn && spotifyImportModal) {
        addSpotifyBtn.addEventListener('click', () => {
            spotifyImportName.value = '';
            spotifyImportUrl.value = '';
            spotifyImportModal.style.display = 'flex';
        });

        spotifyImportCancel.addEventListener('click', () => {
            spotifyImportModal.style.display = 'none';
        });

        spotifyImportSave.addEventListener('click', () => {
            const name = spotifyImportName.value.trim();
            let url = spotifyImportUrl.value.trim();
            
            if (!name || !url) {
                alert('Please enter both a name and a link.');
                return;
            }
            
            if (url.includes('open.spotify.com/') && !url.includes('/embed/')) {
                const match = url.match(/open\.spotify\.com\/(track|playlist|album|artist|show|episode)\/([a-zA-Z0-9]+)/);
                if (match) {
                    url = `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0&compact=1`;
                }
            } else if (url.includes('<iframe')) {
                const srcMatch = url.match(/src="([^"]+)"/);
                if (srcMatch) {
                    url = srcMatch[1];
                }
            }
            
            savedPlaylists.push({ name, url });
            localStorage.setItem('spotifyPlaylists', JSON.stringify(savedPlaylists));
            localStorage.setItem('spotifyLastSelected', savedPlaylists.length - 1);
            renderSpotifyPlaylists();
            
            spotifyImportModal.style.display = 'none';
        });
    }

    // ── AI Chat Widget Logic ───────────────────────────────────────────────────
    const aiChatBtn = document.getElementById('ai-chat-btn');
    const aiChatWidget = document.getElementById('ai-chat-widget');
    const aiChatClose = document.getElementById('ai-chat-close');
    const aiChatHeader = document.getElementById('ai-chat-header');
    const aiChatInput = document.getElementById('ai-chat-input');
    const aiChatSend = document.getElementById('ai-chat-send');
    const aiChatMessages = document.getElementById('ai-chat-messages');

    if (aiChatBtn && aiChatWidget) {
        aiChatBtn.addEventListener('click', () => {
            aiChatWidget.style.display = 'flex';
            aiChatBtn.style.display = 'none';
        });

        aiChatClose.addEventListener('click', () => {
            aiChatWidget.style.display = 'none';
            aiChatBtn.style.display = 'flex';
        });

        let isDragAI = false, aiDx = 0, aiDy = 0;
        if (aiChatHeader) {
            aiChatHeader.addEventListener('mousedown', (e) => {
                isDragAI = true;
                const rect = aiChatWidget.getBoundingClientRect();
                aiDx = e.clientX - rect.left;
                aiDy = e.clientY - rect.top;
                aiChatHeader.style.cursor = 'grabbing';
                e.preventDefault();
            });
            document.addEventListener('mousemove', (e) => {
                if (!isDragAI) return;
                aiChatWidget.style.left = (e.clientX - aiDx) + 'px';
                aiChatWidget.style.top = (e.clientY - aiDy) + 'px';
                aiChatWidget.style.bottom = 'auto';
                aiChatWidget.style.right = 'auto';
            });
            document.addEventListener('mouseup', () => {
                isDragAI = false;
                aiChatHeader.style.cursor = 'grab';
            });
        }

        const appendMessage = (text, isUser) => {
            const div = document.createElement('div');
            div.style.padding = '12px 15px';
            div.style.maxWidth = '85%';
            div.style.color = 'white';
            div.style.border = '1px solid rgba(255,255,255,0.1)';
            div.style.fontSize = '14px';
            div.style.lineHeight = '1.4';
            div.innerHTML = escapeHTML(text).replace(/\n/g, '<br>');
            
            if (isUser) {
                div.style.background = 'rgba(255,255,255,0.1)';
                div.style.borderRadius = '15px 15px 0 15px';
                div.style.alignSelf = 'flex-end';
            } else {
                div.style.background = 'rgba(99,102,241,0.2)';
                div.style.border = '1px solid rgba(99,102,241,0.3)';
                div.style.borderRadius = '15px 15px 15px 0';
                div.style.alignSelf = 'flex-start';
            }
            
            aiChatMessages.appendChild(div);
            aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
        };

        const sendMessage = async () => {
            const text = aiChatInput.value.trim();
            if (!text) return;
            
            appendMessage(text, true);
            aiChatInput.value = '';
            
            const loadingId = 'loading-' + Date.now();
            const loadingDiv = document.createElement('div');
            loadingDiv.id = loadingId;
            loadingDiv.style.alignSelf = 'flex-start';
            loadingDiv.style.color = 'var(--text-muted)';
            loadingDiv.style.fontSize = '12px';
            loadingDiv.textContent = 'Typing...';
            aiChatMessages.appendChild(loadingDiv);
            aiChatMessages.scrollTop = aiChatMessages.scrollHeight;

            try {
                const res = await fetch('/api/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message: text })
                });
                
                const data = await res.json();
                document.getElementById(loadingId)?.remove();
                
                if (res.ok) {
                    appendMessage(data.reply, false);
                } else {
                    appendMessage("Error: " + (data.error || 'Failed to get response.'), false);
                }
            } catch (err) {
                document.getElementById(loadingId)?.remove();
                appendMessage("Network error.", false);
            }
        };

        aiChatSend?.addEventListener('click', sendMessage);
        aiChatInput?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMessage();
        });
    }

    renderSpotifyPlaylists();

    // -- Spreadsheet Tracker Logic --
    let currentMonth = new Date();
    let habits = [];
    let completions = [];
    let chartInstance = null;
    
    const sheetEl = {
        monthTitle: document.getElementById('month-title'),
        calendarPicker: document.getElementById('calendar-picker'),
        totalHabitsCount: document.getElementById('total-habits-count'),
        completedHabitsCount: document.getElementById('completed-habits-count'),
        overallProgressBar: document.getElementById('overall-progress-bar'),
        habitTable: document.getElementById('habit-table'),
        analysisList: document.getElementById('analysis-list'),
        bottomTabsContainer: document.getElementById('bottom-tabs-container')
    };

    const generateTabs = () => {
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        if(sheetEl.bottomTabsContainer) {
            sheetEl.bottomTabsContainer.innerHTML = '';
            months.forEach((m, idx) => {
                const div = document.createElement('div');
                div.className = 'tab-item';
                div.textContent = m;
                if (currentMonth.getMonth() === idx) {
                    div.classList.add('active');
                }
                div.addEventListener('click', () => {
                    document.querySelectorAll('.bottom-tabs .tab-item').forEach(t => t.classList.remove('active'));
                    div.classList.add('active');
                    currentMonth.setMonth(idx);
                    if (window.loadSheetData) window.loadSheetData();
                });
                sheetEl.bottomTabsContainer.appendChild(div);
            });
        }
    };
    
    window.loadSheetData = async () => {
        if(!sheetEl.monthTitle) return;
        sheetEl.monthTitle.textContent = currentMonth.toLocaleString('default', { month: 'long' });
        
        if(sheetEl.calendarPicker) {
            sheetEl.calendarPicker.value = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth()+1).padStart(2,'0')}`;
        }
        
        try {
            const [tasksRes, compRes] = await Promise.all([
                fetch('/api/tasks'),
                fetch(`/api/completions?month=${currentMonth.getFullYear()}-${String(currentMonth.getMonth()+1).padStart(2,'0')}`)
            ]);
            
            if (tasksRes.ok && compRes.ok) {
                habits = await tasksRes.json();
                completions = await compRes.json();
                renderSpreadsheet();
            }
        } catch (err) { console.error("Error loading data", err); }
    };
    
    const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
    
    window.toggleCompletion = async (taskId, dateStr, currentStatus) => {
        try {
            const res = await fetch('/api/completions/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    task_id: taskId,
                    date: dateStr,
                    completed: !currentStatus
                })
            });
            if (res.ok) {
                if (!currentStatus) {
                    completions.push({ task_id: taskId, date: dateStr, completed: 1 });
                } else {
                    completions = completions.filter(c => !(c.task_id === taskId && c.date === dateStr));
                }
                renderSpreadsheet();
            }
        } catch (err) { console.error("Error toggling completion", err); }
    };
    
    window.addNewHabit = async () => {
        const input = document.getElementById('new-habit-input');
        if(!input) return;
        const title = input.value.trim();
        if(!title) return;
        try {
            const res = await fetch('/api/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, points: 10, priority: 'Medium' })
            });
            if(res.ok) {
                input.value = '';
                window.loadSheetData();
            }
        } catch(e) { console.error(e); }
    };
    
    window.deleteHabitBox = async (id) => {
        if(!confirm("Are you sure you want to delete this habit and all its tracking data?")) return;
        try {
            const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
            if(res.ok) window.loadSheetData();
        } catch(e) { console.error(e); }
    };

    const renderManageHabits = () => {
        const mgmtList = document.getElementById('habit-management-list');
        if(!mgmtList) return;
        
        let html = '';
        habits.forEach(habit => {
            let escapedTitle = escapeHTML(habit.title).replace(/'/g, "\\'");
            html += `
                <div class="glass-card" style="display:flex; justify-content:space-between; align-items:center; padding:10px 15px; background:rgba(255,255,255,0.02);">
                    <div style="color:var(--text-primary); font-weight:500;">${escapeHTML(habit.title)}</div>
                    <div style="display:flex; gap:10px;">
                        <button onclick="window.editTask(${habit.id}, '${escapedTitle}')" style="background:none; border:none; color:var(--text-secondary); cursor:pointer;" title="Edit"><i data-lucide="edit-3"></i></button>
                        <button onclick="window.deleteHabitBox(${habit.id})" style="background:none; border:none; color:var(--danger); cursor:pointer;" title="Delete"><i data-lucide="trash-2"></i></button>
                    </div>
                </div>
            `;
        });
        mgmtList.innerHTML = html;
        lucide.createIcons();
    };

    const renderSpreadsheet = () => {
        if(!sheetEl.habitTable) return;
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const daysInMonth = getDaysInMonth(year, month);
        
        let html = '';
        
        let weekRow = `<tr><th class="col-habit-name" rowspan="3">My Habits</th>`;
        let currentWeek = 1;
        for (let i = 1; i <= daysInMonth; i++) {
            let date = new Date(year, month, i);
            let span = 1;
            let daysLeft = daysInMonth - i + 1;
            let daysToFriday = (12 - date.getDay()) % 7;
            if (date.getDay() === 6) daysToFriday = 6;
            span = Math.min(daysLeft, daysToFriday + 1);
            
            if (i === 1 || date.getDay() === 6) {
                weekRow += `<th colspan="${span}">Week ${currentWeek}</th>`;
                currentWeek++;
            }
        }
        weekRow += `</tr>`;
        
        let dayStrRow = `<tr>`;
        const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
        for (let i = 1; i <= daysInMonth; i++) {
            let dayIndex = new Date(year, month, i).getDay();
            let cls = dayIndex === 0 ? "col-day week-start" : "col-day";
            dayStrRow += `<th class="${cls}">${dayNames[dayIndex]}</th>`;
        }
        dayStrRow += `</tr>`;
        
        let dateRow = `<tr>`;
        for (let i = 1; i <= daysInMonth; i++) {
            let dayIndex = new Date(year, month, i).getDay();
            let cls = dayIndex === 0 ? "col-day week-start" : "col-day";
            dateRow += `<th class="${cls}">${i}</th>`;
        }
        dateRow += `</tr>`;
        
        html += weekRow + dayStrRow + dateRow;
        
        let dailyDoneCount = Array(daysInMonth).fill(0);
        let totalPossible = habits.length * daysInMonth;
        
        let todayObj = new Date();
        let todayStrLocal = `${todayObj.getFullYear()}-${String(todayObj.getMonth()+1).padStart(2,'0')}-${String(todayObj.getDate()).padStart(2,'0')}`;
        
        habits.forEach(habit => {
            let escapedTitle = escapeHTML(habit.title).replace(/'/g, "\\'");
            let rowHtml = `<tr><td class="col-habit-name" style="cursor:pointer;" title="Click to edit task" onclick="window.editTask(${habit.id}, '${escapedTitle}')">${escapeHTML(habit.title)} <i data-lucide="edit-3" style="width:12px; height:12px; margin-left:8px; opacity:0.5; vertical-align:middle;"></i></td>`;
            for (let i = 1; i <= daysInMonth; i++) {
                let dStr = `${year}-${String(month+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
                let isDone = completions.some(c => c.task_id === habit.id && c.date === dStr);
                
                let dayIndex = new Date(year, month, i).getDay();
                let weekClass = dayIndex === 0 ? " week-start" : "";
                
                if (isDone) dailyDoneCount[i-1]++;
                
                let checkMark = isDone ? '<span style="color: var(--success); font-weight: bold;">✓</span>' : '';
                if (dStr === todayStrLocal) {
                    rowHtml += `<td class="cell-checkbox${weekClass}" onclick="window.toggleCompletion(${habit.id}, '${dStr}', ${isDone})">${checkMark}</td>`;
                } else {
                    let opacity = isDone ? '1' : '0.3';
                    rowHtml += `<td class="cell-checkbox disabled-cell${weekClass}" style="cursor:not-allowed; opacity:${opacity};">${checkMark}</td>`;
                }
            }
            rowHtml += `</tr>`;
            html += rowHtml;
        });
        
        let progressRow = `<tr class="summary-row"><td class="summary-row-title">Progress</td>`;
        let doneRow = `<tr class="summary-row"><td class="summary-row-title">Done</td>`;
        let notDoneRow = `<tr class="summary-row"><td class="summary-row-title">Not Done</td>`;
        
        let progressData = [];
        
        for (let i = 0; i < daysInMonth; i++) {
            let done = dailyDoneCount[i];
            let notDone = habits.length - done;
            let progPct = habits.length > 0 ? Math.round((done / habits.length) * 100) : 0;
            progressData.push(progPct);
            
            progressRow += `<td>${progPct}%</td>`;
            doneRow += `<td>${done}</td>`;
            notDoneRow += `<td>${notDone}</td>`;
        }
        progressRow += `</tr>`;
        doneRow += `</tr>`;
        notDoneRow += `</tr>`;
        
        html += progressRow + doneRow + notDoneRow;
        
        sheetEl.habitTable.innerHTML = html;
        
        let totalCompleted = completions.length;
        sheetEl.totalHabitsCount.textContent = habits.length;
        sheetEl.completedHabitsCount.textContent = totalCompleted;
        let overallProg = totalPossible > 0 ? (totalCompleted / totalPossible) * 100 : 0;
        sheetEl.overallProgressBar.style.width = overallProg + `%`;
        
        document.querySelectorAll('.cell-checkbox:not(.disabled-cell)').forEach(cell => {
            cell.addEventListener('click', function() {
                document.querySelectorAll('.cell-active').forEach(c => c.classList.remove('cell-active'));
                this.classList.add('cell-active');
            });
        });
        
        renderManageHabits();
        renderChart(progressData, daysInMonth);
        renderAnalysis();
        lucide.createIcons(); // Re-render edit icons
    };
    
    const renderChart = (data, daysInMonth) => {
        const ctx = document.getElementById('progressChart');
        if(!ctx) return;
        if (chartInstance) chartInstance.destroy();
        
        let labels = Array.from({length: daysInMonth}, (_, i) => i + 1);
        
        chartInstance = new Chart(ctx.getContext('2d'), {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Progress %',
                    data: data,
                    borderColor: '#6366f1',
                    backgroundColor: 'rgba(99, 102, 241, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
                    y: { 
                        min: 0, 
                        max: 100, 
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { stepSize: 25, color: '#94a3b8', callback: val => val + '%' }
                    }
                }
            }
        });
    };
    
    const renderAnalysis = () => {
        if(!sheetEl.analysisList) return;
        let html = '';
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const daysInMonth = getDaysInMonth(year, month);
        
        habits.forEach(habit => {
            let actual = completions.filter(c => c.task_id === habit.id).length;
            let goal = daysInMonth;
            let pct = (actual / goal) * 100;
            
            html += `
                <div class="analysis-item">
                    <div style="flex:1">${goal}</div>
                    <div style="flex:1; font-weight:bold; color:var(--text-primary);">${actual}</div>
                    <div class="analysis-bar-container">
                        <div class="analysis-bar-fill" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;
        });
        
        sheetEl.analysisList.innerHTML = html;
        
        const calGrid = document.getElementById('mini-calendar-grid');
        if (calGrid) {
            let calHtml = '';
            const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
            dayNames.forEach(d => calHtml += `<div class="cal-day-header">${d}</div>`);
            
            const firstDayIndex = new Date(year, month, 1).getDay();
            for(let i=0; i<firstDayIndex; i++) {
                calHtml += `<div class="cal-cell empty"></div>`;
            }
            
            for(let i=1; i<=daysInMonth; i++) {
                let dStr = `${year}-${String(month+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
                let compsForDay = completions.filter(c => c.date === dStr).length;
                let opacity = habits.length > 0 ? compsForDay / habits.length : 0;
                
                let bgStyle = '';
                let titleStr = `${compsForDay} / ${habits.length} habits completed`;
                if(opacity > 0) {
                    let alpha = 0.2 + (0.8 * opacity);
                    bgStyle = `background: rgba(16, 185, 129, ${alpha}); color: white; border: 1px solid rgba(255,255,255,0.1);`;
                }
                
                calHtml += `<div class="cal-cell" style="${bgStyle}; cursor: pointer;" title="${titleStr}" onclick="window.updateAnalyticsCircle(${compsForDay}, ${habits.length})">${i}</div>`;
            }
            calGrid.innerHTML = calHtml;
        }
        
        window.updateAnalyticsCircle = (completed, total) => {
            const circlePct = document.getElementById('analysis-circle-pct');
            const circleProg = document.getElementById('analysis-circle-progress');
            if (circlePct && circleProg) {
                let pct = total > 0 ? Math.round((completed / total) * 100) : 0;
                circlePct.textContent = `${pct}%`;
                const circumference = 2 * Math.PI * 65; // r=65
                const offset = circumference - (pct / 100) * circumference;
                circleProg.style.strokeDashoffset = offset;
            }
        };

        const circlePct = document.getElementById('analysis-circle-pct');
        const circleProg = document.getElementById('analysis-circle-progress');
        if (circlePct && circleProg) {
            let todayObj = new Date();
            let todayStrLocal = `${todayObj.getFullYear()}-${String(todayObj.getMonth()+1).padStart(2,'0')}-${String(todayObj.getDate()).padStart(2,'0')}`;
            
            let todayPossible = habits.length;
            let todayCompleted = completions.filter(c => c.date === todayStrLocal).length;
            
            window.updateAnalyticsCircle(todayCompleted, todayPossible);
        }
    };
    
    // Init spreadsheet parts
    if(sheetEl.habitTable) {
        generateTabs();
        
        if (sheetEl.calendarPicker) {
            sheetEl.calendarPicker.addEventListener('change', (e) => {
                if (e.target.value) {
                    const [y, m] = e.target.value.split('-');
                    currentMonth.setFullYear(parseInt(y), parseInt(m) - 1, 1);
                    document.querySelectorAll('.bottom-tabs .tab-item').forEach((t, i) => {
                        t.classList.toggle('active', i === currentMonth.getMonth());
                    });
                    window.loadSheetData();
                }
            });
        }
        
        window.loadSheetData();
    }
});
