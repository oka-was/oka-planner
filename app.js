// app.js - UI Control & Navigation logic

document.addEventListener('DOMContentLoaded', () => {
    // NOTE: checkStorageAvailability() は showModal() 定義後に呼び出す（L133以降）

    // DOM Elements
    const navItems = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.view');
    const btnSettings = document.getElementById('btn-settings');
    const headerTitle = document.getElementById('header-title');

    // Title Map
    const titleMap = {
        'view-dashboard': 'ダッシュボード',
        'view-calendar': '予定',
        'view-expense': '入力',
        'view-settings': '設定'
    };

    // --- Navigation Logic ---
    function switchView(targetId) {
        // Update active class on views
        views.forEach(view => {
            if (view.id === targetId) {
                view.classList.remove('hidden');
                view.classList.add('active');
            } else {
                view.classList.remove('active');
                view.classList.add('hidden');
            }
        });

        // Update active class on nav items (if applicable)
        navItems.forEach(item => {
            if (item.dataset.target === targetId) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });

        // Update header title
        headerTitle.textContent = titleMap[targetId] || 'PWA App';
    }

    // Nav Item Click
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            // Prevent default to avoid any weird PWA behaviors
            e.preventDefault();
            const targetId = item.dataset.target;
            switchView(targetId);
        });
    });

    // Settings Button Click
    btnSettings.addEventListener('click', () => {
        switchView('view-settings');
        // Deselect all bottom nav items since settings isn't there
        navItems.forEach(item => item.classList.remove('active'));
    });

    // --- Numpad Logic (Expense UI) ---
    const expenseDisplay = document.getElementById('expense-amount-display');
    const numpadBtns = document.querySelectorAll('.numpad-btn');
    let currentAmountStr = '0';

    numpadBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.val;

            if (val === 'C') {
                currentAmountStr = '0';
            } else if (val === 'D') {
                currentAmountStr = currentAmountStr.slice(0, -1);
                if (currentAmountStr === '') currentAmountStr = '0';
            } else {
                if (currentAmountStr === '0') {
                    currentAmountStr = val;
                } else {
                    // Prevent crazy large numbers
                    if (currentAmountStr.length < 10) {
                        currentAmountStr += val;
                    }
                }
            }

            // Format format with commas
            const num = parseInt(currentAmountStr, 10);
            expenseDisplay.textContent = num.toLocaleString();
        });
    });

    document.getElementById('btn-save-expense').addEventListener('click', async () => {
        const amount = parseInt(currentAmountStr, 10);
        if (amount <= 0) {
            alert('金額を入力してください');
            return;
        }

        const cat = document.getElementById('expense-category').value;
        const memo = document.getElementById('expense-memo').value;
        let dtStr = document.getElementById('expense-date').value;

        if (!dtStr) {
            const dt = new Date();
            dtStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        }

        await addExpense(amount, cat, memo, dtStr);

        // Micro-interaction: visual feedback
        const btn = document.getElementById('btn-save-expense');
        const originalText = btn.textContent;
        btn.textContent = '✓ 記録しました';
        btn.style.backgroundColor = '#1dd1a1'; // Green success

        // Reset form
        currentAmountStr = '0';
        expenseDisplay.textContent = '0';
        document.getElementById('expense-memo').value = '';

        setTimeout(() => {
            btn.textContent = originalText;
            btn.style.backgroundColor = ''; // Restore CSS variable
            updateDashboard(); // Refresh data
            renderCalendar(); // Refresh calendar dots
        }, 1200);
    });

    // Helper: Modal Controller
    window.showModal = function (title, msg) {
        document.getElementById('warning-title').textContent = title;
        document.getElementById('warning-msg').textContent = msg;
        document.getElementById('warning-modal').classList.remove('hidden');
    }

    document.getElementById('btn-warning-close').addEventListener('click', () => {
        document.getElementById('warning-modal').classList.add('hidden');
    });

    // showModal 定義済み → ここで安全に呼び出し
    checkStorageAvailability();

    // --- Data Safety Check ---
    function checkStorageAvailability() {
        try {
            const testKey = '__test__';
            localStorage.setItem(testKey, testKey);
            localStorage.removeItem(testKey);

            // Storage is available. Now check if it's the very first launch.
            if (!localStorage.getItem('app_launched_once')) {
                // Initial Launch Warning (Edge Case ①-a)
                showModal(
                    'データ保存に関する大切なお願い',
                    'このアプリはセキュリティのため「完全ローカル保存」を採用しています。Safariの「履歴とWebサイトデータを消去」を行うとデータが全て消えてしまいます。設定画面から定期的バックアップをお願いします。'
                );
                localStorage.setItem('app_launched_once', 'true');
            }
        } catch (e) {
            // Likely Private Browsing Mode
            document.getElementById('btn-warning-close')?.remove(); // Prevent closing
            showModal(
                'プライベートモード警告',
                'プライベートブラウズがオンになっています。この状態では入力したデータが保存されません。通常モードでSafariを開き直してください。'
            );
        }
    }

    // --- Dashboard & Settings Logic ---
    async function loadSettings() {
        const budget = await getSetting('budget') || { amount: 50000 };
        const cycle = await getSetting('billing_cycle') || { day: 1 };

        document.getElementById('setting-budget').value = budget.amount;
        document.getElementById('setting-cycle').value = cycle.day;
        document.getElementById('total-budget').textContent = `¥${budget.amount.toLocaleString()}`;
        return { budget: budget.amount, cycle: cycle.day };
    }

    document.getElementById('btn-save-settings').addEventListener('click', async () => {
        const b = parseInt(document.getElementById('setting-budget').value, 10);
        const c = parseInt(document.getElementById('setting-cycle').value, 10);
        if (!isNaN(b)) await setSetting('budget', { amount: b });
        if (!isNaN(c)) await setSetting('billing_cycle', { day: c });
        showModal('完了', '設定を保存しました');
        updateDashboard();
    });

    async function updateDashboard() {
        const settings = await loadSettings();
        const date = new Date();
        const currentYearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        // In a real app with custom cycle, we would calculate the exact date range.
        // For simplicity here, we just use the current month string.

        const expenses = await getExpensesByMonth(currentYearMonth);
        const total = expenses.reduce((sum, exp) => sum + exp.amount, 0);

        document.getElementById('current-expense').textContent = `¥${total.toLocaleString()}`;

        const progressEl = document.getElementById('budget-progress');
        let ratio = (total / settings.budget) * 100;
        if (ratio > 100) ratio = 100;
        progressEl.style.width = `${ratio}%`;

        if (ratio > 90) {
            progressEl.style.backgroundColor = 'var(--acc-primary)'; // Red/Pink warning
        } else {
            progressEl.style.backgroundColor = 'var(--acc-secondary)'; // Normal Blue
        }

        updateChart(expenses);
    }

    // --- Chart.js Integration ---
    let myChart = null;
    function updateChart(expenses) {
        const ctx = document.getElementById('expense-pie-chart').getContext('2d');

        // aggregate by category
        const catMap = {};
        expenses.forEach(e => {
            catMap[e.category] = (catMap[e.category] || 0) + e.amount;
        });

        const labels = Object.keys(catMap);
        const data = Object.values(catMap);

        if (myChart) {
            myChart.destroy();
        }

        if (labels.length === 0) {
            return; // Draw nothing
        }

        myChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: [
                        '#ff9ff3', '#48dbfb', '#1dd1a1', '#c8d6e5', '#feca57'
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { color: 'var(--text-primary)' } }
                }
            }
        });
    }

    // --- Calendar & Event Logic ---
    let currentCalDate = new Date();
    const calGrid = document.getElementById('calendar-grid');
    const monthDisplay = document.getElementById('current-month-display');

    async function renderCalendar() {
        calGrid.innerHTML = '';
        const year = currentCalDate.getFullYear();
        const month = currentCalDate.getMonth();

        monthDisplay.textContent = `${year}年${month + 1}月`;

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        // previous month days
        for (let i = 0; i < firstDay; i++) {
            const d = document.createElement('div');
            d.className = 'cal-day other-month';
            calGrid.appendChild(d);
        }

        // current month days
        const today = new Date();
        const tags = await getSetting('tags') || { value: [] };
        const tagMap = {};
        tags.value.forEach(t => tagMap[t.id] = t.color);

        // Optimization: Fetch all events & expenses for this month once
        const yearMonthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
        const db = await initDB();
        const allEvents = await db.getAllFromIndex('events', 'date');
        const monthEvents = allEvents.filter(e => e.date.startsWith(yearMonthStr));
        const monthExpenses = await getExpensesByMonth(yearMonthStr);

        for (let i = 1; i <= daysInMonth; i++) {
            const dt = new Date(year, month, i);
            const dtStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;

            const cell = document.createElement('div');
            cell.className = 'cal-day';
            cell.textContent = i;
            if (dt.toDateString() === today.toDateString()) {
                cell.classList.add('today');
            }

            // Draw Events (Dots)
            const dayEvents = monthEvents.filter(e => e.date === dtStr);
            if (dayEvents.length > 0) {
                const dotContainer = document.createElement('div');
                dotContainer.style.display = 'flex';
                dotContainer.style.gap = '2px';
                dotContainer.style.marginTop = '4px';
                dayEvents.forEach(e => {
                    const dot = document.createElement('div');
                    dot.style.width = '6px';
                    dot.style.height = '6px';
                    dot.style.borderRadius = '3px';
                    dot.style.backgroundColor = tagMap[e.tagId] || 'var(--text-secondary)';
                    dotContainer.appendChild(dot);
                });
                cell.appendChild(dotContainer);
            }

            // Draw Expenses (Small Text)
            const dayExpenses = monthExpenses.filter(e => e.date === dtStr);
            if (dayExpenses.length > 0) {
                const sum = dayExpenses.reduce((acc, curr) => acc + curr.amount, 0);
                const expLabel = document.createElement('div');
                expLabel.style.fontSize = '0.65rem';
                expLabel.style.color = 'var(--text-secondary)';
                expLabel.style.marginTop = '2px';
                expLabel.textContent = `¥${sum}`;
                cell.appendChild(expLabel);
            }

            cell.addEventListener('click', () => {
                document.querySelectorAll('.cal-day').forEach(el => el.classList.remove('selected'));
                cell.classList.add('selected');
                document.getElementById('event-date').value = dtStr;
            });

            calGrid.appendChild(cell); // FIX: append cell, not d
        }
    }

    document.getElementById('btn-prev-month').addEventListener('click', () => {
        // 月の1日を基準にすることで「3月31日の前月 → 3月2日」になるバグを防止
        currentCalDate = new Date(currentCalDate.getFullYear(), currentCalDate.getMonth() - 1, 1);
        renderCalendar();
    });

    document.getElementById('btn-next-month').addEventListener('click', () => {
        currentCalDate = new Date(currentCalDate.getFullYear(), currentCalDate.getMonth() + 1, 1);
        renderCalendar();
    });

    // --- Modal Logic ---
    const eventModal = document.getElementById('event-modal');

    document.getElementById('btn-add-event').addEventListener('click', async () => {
        // Populate Tags select
        const tags = await getSetting('tags') || { value: [] };
        const select = document.getElementById('event-tag');
        select.innerHTML = '';
        tags.value.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = t.name;
            select.appendChild(opt);
        });

        if (!document.getElementById('event-date').value) {
            const dt = new Date();
            document.getElementById('event-date').value = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        }

        eventModal.classList.remove('hidden');
    });

    document.getElementById('btn-event-cancel').addEventListener('click', () => {
        eventModal.classList.add('hidden');
    });

    document.getElementById('btn-event-save').addEventListener('click', async () => {
        const title = document.getElementById('event-title').value;
        const dt = document.getElementById('event-date').value;
        const tag = document.getElementById('event-tag').value;

        if (!title || !dt) {
            alert('タイトルと日付を入力してください');
            return;
        }

        await addEvent(title, dt, tag);
        eventModal.classList.add('hidden');
        document.getElementById('event-title').value = '';
        renderCalendar();
        updateDashboard(); // Update upcoming events list (impl later)
    });

    // iOS Calendar Integration / ICS Export
    document.getElementById('btn-export-ics').addEventListener('click', () => {
        const title = document.getElementById('event-title').value || '予定';
        const dtStr = document.getElementById('event-date').value;
        if (!dtStr) return alert('日付が選択されていません');

        const dtParts = dtStr.split('-');
        const icsDate = `${dtParts[0]}${dtParts[1]}${dtParts[2]}`; // YYYYMMDD

        // VALUE=DATE で終日イベントとして登録（T000000Z はUTC=前日扱いになるため使わない）
        // ICS仕様はCRLF区切り
        const icsContent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'BEGIN:VEVENT',
            `DTSTART;VALUE=DATE:${icsDate}`,
            `DTEND;VALUE=DATE:${icsDate}`,
            `SUMMARY:${title}`,
            'END:VEVENT',
            'END:VCALENDAR'
        ].join('\r\n');

        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `${title}.ics`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    // --- Backup & Restore Logic ---
    async function updateLastBackupDate() {
        const lastBackup = await getSetting('last_backup');
        const display = document.getElementById('last-backup-date');
        if (lastBackup && lastBackup.date) {
            const dt = new Date(lastBackup.date.replace(/-/g, '/'));
            display.textContent = `${dt.getFullYear()}/${dt.getMonth() + 1}/${dt.getDate()} ${dt.getHours()}:${String(dt.getMinutes()).padStart(2, '0')}`;

            // Warning if older than 7 days
            const daysOld = (new Date() - dt) / (1000 * 60 * 60 * 24);
            if (daysOld > 7) {
                display.style.color = 'var(--acc-primary)';
                display.textContent += ' (バックアップ推奨)';
            } else {
                display.style.color = 'var(--text-secondary)';
            }
        }
    }

    // Call on load for settings view
    updateLastBackupDate();

    document.getElementById('btn-export-data').addEventListener('click', async () => {
        const db = await initDB();
        const data = {};

        for (const storeName of ['events', 'expenses', 'settings']) {
            data[storeName] = await db.getAll(storeName);
        }

        const jsonStr = JSON.stringify(data);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        const now = new Date();
        a.download = `planner_backup_${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}${now.getDate().toString().padStart(2, '0')}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        await setSetting('last_backup', { date: new Date().toISOString() });
        updateLastBackupDate();
        showModal('バックアップ完了', 'データを保存しました。ファイルの紛失にご注意ください。');
    });

    document.getElementById('btn-import-data').addEventListener('click', () => {
        document.getElementById('file-import').click();
    });

    document.getElementById('file-import').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const data = JSON.parse(event.target.result);
                if (!data.events && !data.expenses && !data.settings) {
                    throw new Error('無効なデータ形式です');
                }

                // Confirm Modal logic (Replace)
                if (confirm('現在のすべてのデータを上書きして復元しますか？\n（※キャンセルすると「追加で結合」するか選べます）')) {
                    await restoreData(data, true);
                } else {
                    if (confirm('現在のデータを残したまま、ファイル内のデータを「追加」しますか？')) {
                        await restoreData(data, false);
                    }
                }
            } catch (err) {
                alert('ファイルの読み込みに失敗しました: ' + err.message);
            }
            e.target.value = ''; // reset file input
        };
        reader.readAsText(file);
    });

    async function restoreData(data, replaceAll) {
        const db = await initDB();

        for (const storeName of ['events', 'expenses', 'settings']) {
            if (!data[storeName] || !Array.isArray(data[storeName])) continue;

            const tx = db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);

            const ops = [];
            if (replaceAll) ops.push(store.clear());

            for (const item of data[storeName]) {
                const itemToSave = { ...item }; // 元データのミューテーション回避
                if (!replaceAll && (storeName === 'events' || storeName === 'expenses')) {
                    delete itemToSave.id; // Merge時はIDを削除してautoIncrementに委ねる
                }
                ops.push(store.put(itemToSave));
            }

            await Promise.all(ops); // 並列実行でトランザクション滞留時間を最小化
            await tx.done;
        }

        showModal('復元完了', 'データの復元が完了しました。');
        updateDashboard();
        renderCalendar();
    }

    // Call onload
    setTimeout(() => { updateDashboard(); renderCalendar(); }, 500);

});
