// db.js - IndexedDB Wrapper using idb library

const DB_NAME = 'planner_pwa_db';
const DB_VERSION = 1;

let dbPromise;

function initDB() {
    if (!dbPromise) {
        dbPromise = idb.openDB(DB_NAME, DB_VERSION, {
            async upgrade(db) { // Make upgrade function async
                // Store 1: Events (Schedule)
                if (!db.objectStoreNames.contains('events')) {
                    const eventStore = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
                    eventStore.createIndex('date', 'date');
                }

                // Store 2: Expenses
                if (!db.objectStoreNames.contains('expenses')) {
                    const expStore = db.createObjectStore('expenses', { keyPath: 'id', autoIncrement: true });
                    expStore.createIndex('date', 'date');
                    expStore.createIndex('category', 'category');
                }

                // Store 3: Settings
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }

                // Seed default settings if empty (only on upgrade/creation)
                const tx = db.transaction('settings', 'readwrite');
                const store = tx.objectStore('settings');

                const existingTags = await store.get('tags');
                if (!existingTags) {
                    await store.put({
                        key: 'tags',
                        value: [
                            { id: 'work', name: '仕事', color: '#74b9ff' },
                            { id: 'play', name: '遊び', color: '#ff7675' },
                            { id: 'custom1', name: '予定', color: '#a29bfe' }
                        ]
                    });
                }

                const existingCats = await store.get('categories');
                if (!existingCats) {
                    await store.put({
                        key: 'categories',
                        value: [
                            { id: 'food', name: '食費', color: '#ff9ff3' },
                            { id: 'transport', name: '交通費', color: '#48dbfb' },
                            { id: 'entertainment', name: '娯楽', color: '#1dd1a1' },
                            { id: 'other', name: 'その他', color: '#c8d6e5' }
                        ]
                    });
                }

                const existingBudget = await store.get('budget');
                if (!existingBudget) {
                    await store.put({ key: 'budget', amount: 50000 });
                }

                const existingCycle = await store.get('billing_cycle');
                if (!existingCycle) {
                    await store.put({ key: 'billing_cycle', day: 1 }); // 1 = 1st of month. 32 = end of month
                }

                await tx.done; // Ensure all seeding operations complete before upgrade finishes
            },
        });
    }
    return dbPromise;
}

// --- CRUD for Expenses ---

async function addExpense(amount, category, memo, dateStr) {
    const db = await initDB();
    const tx = db.transaction('expenses', 'readwrite');
    const store = tx.objectStore('expenses');

    const entry = {
        amount: Number(amount),
        category: category,
        memo: memo || '',
        date: dateStr, // YYYY-MM-DD format
        created_at: new Date().toISOString()
    };

    await store.add(entry);
    await tx.done;
    return entry;
}

async function getExpensesByMonth(yearMonth) { // format: 'YYYY-MM'
    const db = await initDB();
    const all = await db.getAllFromIndex('expenses', 'date');
    return all.filter(exp => exp.date.startsWith(yearMonth));
}

// --- CRUD for Events ---

async function addEvent(title, dateStr, tagId) {
    const db = await initDB();
    const tx = db.transaction('events', 'readwrite');

    const entry = {
        title,
        date: dateStr,
        tagId,
        created_at: new Date().toISOString()
    };

    await tx.objectStore('events').add(entry);
    await tx.done;
    return entry;
}

async function getEventsByDate(dateStr) {
    const db = await initDB();
    const all = await db.getAllFromIndex('events', 'date');
    return all.filter(evt => evt.date === dateStr);
}

// --- Settings ---

async function getSetting(key) {
    const db = await initDB();
    return db.get('settings', key);
}

async function setSetting(key, valueObj) {
    const db = await initDB();
    const tx = db.transaction('settings', 'readwrite');
    await tx.objectStore('settings').put({ key, ...valueObj });
    await tx.done;
}

// Initialize on load
initDB().then(() => console.log("IndexedDB Initialized successfully."));
