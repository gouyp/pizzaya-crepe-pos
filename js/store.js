/* Central State Store for "بيتزايا وكريب" with localStorage persistence & cross-tab sync */
(function () {
  const STORAGE_KEY = 'pizzaya_crepe_state_v2';
  const CHANNEL_NAME = 'pizzaya_crepe_sync';
  const SESSION_KEY = 'pizzaya_crepe_session_v1';
  const IDB_NAME = 'pizzaya_crepe_db';
  const IDB_STORE = 'kv';
  const IDB_KEY = 'state_v2';

  let storageEngine = 'localStorage'; // 'indexedDB' | 'localStorage'
  let idbInstance = null;
  let lastSaveError = null;
  let saveQueue = Promise.resolve();

  function openIDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
      } catch (e) {
        reject(e);
      }
    });
  }

  function idbGet(db, key) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function idbSet(db, key, val) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const req = tx.objectStore(IDB_STORE).put(val, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  /* Pure-JS deterministic hash helper (works identically on file:// and http://) */
  function hashPassword(plain, salt = 'pizzaya_v1') {
    const str = `${salt}:${String(plain ?? '')}`;
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
    return `ph1_${hex(h2)}${hex(h1)}`;
  }

  const PERMISSION_KEYS = [
    'dashboard', 'pos', 'posCustomItem', 'tables', 'kds', 'shifts', 'shiftsHistory',
    'editInvoices', 'menuView', 'menuAdd', 'menuManage', 'inventory', 'reports', 'qr', 'settings'
  ];

  const ROLE_PRESETS = {
    admin: {
      dashboard: true, pos: true, posCustomItem: true, tables: true, kds: true,
      shifts: true, shiftsHistory: true, editInvoices: true,
      menuView: true, menuAdd: true, menuManage: true, inventory: true, reports: true, qr: true, settings: true
    },
    cashier: {
      dashboard: false, pos: true, posCustomItem: true, tables: true, kds: true,
      shifts: true, shiftsHistory: false, editInvoices: true,
      menuView: false, menuAdd: true, menuManage: false, inventory: false, reports: false, qr: false, settings: false
    },
    kitchen: {
      dashboard: false, pos: false, posCustomItem: false, tables: false, kds: true,
      shifts: false, shiftsHistory: false, editInvoices: false,
      menuView: false, menuAdd: false, menuManage: false, inventory: false, reports: false, qr: false, settings: false
    },
    waiter: {
      dashboard: false, pos: true, posCustomItem: false, tables: true, kds: false,
      shifts: false, shiftsHistory: false, editInvoices: false,
      menuView: false, menuAdd: false, menuManage: false, inventory: false, reports: false, qr: false, settings: false
    }
  };

  function createDefaultUsers() {
    return [
      {
        id: 'usr_admin', username: 'admin', fullName: 'المدير العام', role: 'admin',
        passwordHash: hashPassword('admin123'), active: true,
        permissions: { ...ROLE_PRESETS.admin }, createdAt: new Date().toISOString()
      },
      {
        id: 'usr_cashier', username: 'cashier', fullName: 'كاشير الصالة', role: 'cashier',
        passwordHash: hashPassword('1234'), active: true,
        permissions: { ...ROLE_PRESETS.cashier }, createdAt: new Date().toISOString()
      },
      {
        id: 'usr_chef', username: 'chef', fullName: 'شيف المطبخ', role: 'kitchen',
        passwordHash: hashPassword('1234'), active: true,
        permissions: { ...ROLE_PRESETS.kitchen }, createdAt: new Date().toISOString()
      },
      {
        id: 'usr_waiter', username: 'waiter', fullName: 'مضيف الصالة', role: 'waiter',
        passwordHash: hashPassword('1234'), active: true,
        permissions: { ...ROLE_PRESETS.waiter }, createdAt: new Date().toISOString()
      }
    ];
  }

  const todayISO = (offsetDays = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  const timeAgoISO = (minutesAgo) => new Date(Date.now() - minutesAgo * 60000).toISOString();
  const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const CREPE_EXTRAS = [
    { name: 'إكسترا موتزاريلا', price: 20 },
    { name: 'جبن شيدر / رومي', price: 15 },
    { name: 'هلابينو', price: 10 },
    { name: 'مشروم طازج', price: 15 },
    { name: 'زيتون أسود', price: 10 },
    { name: 'صوص شيدر / رانش', price: 15 },
    { name: 'بدون بصل', price: 0 },
    { name: 'سبايسي', price: 0 }
  ];

  const PIZZA_EXTRAS = [
    { name: 'أطراف محشية جبن', price: 35 },
    { name: 'أطراف سوسيس', price: 40 },
    { name: 'إكسترا موتزاريلا', price: 25 },
    { name: 'هلابينو', price: 12 },
    { name: 'مشروم', price: 18 },
    { name: 'صوص رانش إضافي', price: 15 },
    { name: 'عجينة رفيعة (إيطالي)', price: 0 },
    { name: 'عجينة سميكة (بان)', price: 0 }
  ];

  const SWEET_EXTRAS = [
    { name: 'إكسترا نوتيلا', price: 20 },
    { name: 'مكسرات وبندق', price: 20 },
    { name: 'قطع موز / فراولة', price: 15 },
    { name: 'صوص لوتس / وايت شوكو', price: 15 },
    { name: 'بولة آيس كريم', price: 25 }
  ];

  const crepeSizes = (tri, large, roll) => [
    { name: 'مثلث وسط', price: tri },
    { name: 'مثلث كبير', price: large },
    { name: 'رول سوبر', price: roll }
  ];

  const pizzaSizes = (s, m, l, xl) => [
    { name: 'صغير (S)', price: s },
    { name: 'وسط (M)', price: m },
    { name: 'كبير (L)', price: l },
    { name: 'فاميلي (XL)', price: xl }
  ];

  const sweetSizes = (tri, roll, dbl) => [
    { name: 'مثلث', price: tri },
    { name: 'رول', price: roll },
    { name: 'سوبر دبل', price: dbl }
  ];

  function createSeedState() {
    const categories = [
      { id: 'cat_crepe_meat', name: 'كريب لحوم وفراخ', nameEn: 'Meat & Chicken Crepes', icon: '🌯', sort: 1 },
      { id: 'cat_crepe_cheese', name: 'كريب جبن وإضافات', nameEn: 'Cheese Crepes', icon: '🧀', sort: 2 },
      { id: 'cat_pizza', name: 'بيتزا إيطالي وشرقي', nameEn: 'Italian & Oriental Pizza', icon: '🍕', sort: 3 },
      { id: 'cat_crepe_sweet', name: 'كريب حلو', nameEn: 'Sweet Crepes', icon: '🍫', sort: 4 },
      { id: 'cat_hot', name: 'قسم السخن', nameEn: 'Hot Section & Drinks', icon: '🔥', sort: 5 }
    ];

    const menuItems = [
      // --- كريب لحوم وفراخ ---
      {
        id: 'cm1', categoryId: 'cat_crepe_meat', name: 'كريب فراخ كريسبي', nameEn: 'Crispy Chicken Crepe',
        price: 85, cost: 38, prepTime: 10, emoji: '🌯', available: true,
        description: 'قطع دجاج كريسبي مقرمشة، موتزاريلا، كابوتشا، مايونيز وبطاطس',
        sizes: crepeSizes(85, 105, 125), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_chicken', qty: 0.16 }, { invId: 'inv_mozz', qty: 0.08 }]
      },
      {
        id: 'cm2', categoryId: 'cat_crepe_meat', name: 'كريب زنجر سبايسي', nameEn: 'Spicy Zinger Crepe',
        price: 90, cost: 40, prepTime: 10, emoji: '🌶️', available: true,
        description: 'دجاج زنجر حار مقرمش مع صوص حار وجبن موتزاريلا وهلابينو',
        sizes: crepeSizes(90, 110, 130), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_chicken', qty: 0.16 }, { invId: 'inv_mozz', qty: 0.08 }]
      },
      {
        id: 'cm3', categoryId: 'cat_crepe_meat', name: 'كريب شيش طاووق', nameEn: 'Shish Tawook Crepe',
        price: 85, cost: 39, prepTime: 12, emoji: '🍗', available: true,
        description: 'شيش طاووق متبل مشوي على الجريل، فلفل ألوان، زيتون وموتزاريلا',
        sizes: crepeSizes(85, 105, 125), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_chicken', qty: 0.17 }, { invId: 'inv_mozz', qty: 0.07 }]
      },
      {
        id: 'cm4', categoryId: 'cat_crepe_meat', name: 'كريب فاهيتا فراخ', nameEn: 'Chicken Fajita Crepe',
        price: 90, cost: 41, prepTime: 12, emoji: '🌯', available: true,
        description: 'شرائح فراخ فاهيتا مع بصل مكرمل، فلفل ألوان وصوص شيدر',
        sizes: crepeSizes(90, 110, 130), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_chicken', qty: 0.17 }, { invId: 'inv_mozz', qty: 0.08 }]
      },
      {
        id: 'cm5', categoryId: 'cat_crepe_meat', name: 'كريب بانيه مقرمش', nameEn: 'Pane Chicken Crepe',
        price: 80, cost: 36, prepTime: 10, emoji: '🥪', available: true,
        description: 'بانيه طازج ذهبي، جبن موتزاريلا، خيار مخلل، كاتشب ومايونيز',
        sizes: crepeSizes(80, 100, 120), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_chicken', qty: 0.15 }]
      },
      {
        id: 'cm6', categoryId: 'cat_crepe_meat', name: 'كريب شاورما فراخ', nameEn: 'Chicken Shawarma Crepe',
        price: 85, cost: 38, prepTime: 10, emoji: '🌯', available: true,
        description: 'شاورما فراخ بالثومية، بطاطس، خيار مخلل وموتزاريلا سايحة',
        sizes: crepeSizes(85, 105, 125), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_chicken', qty: 0.16 }]
      },
      {
        id: 'cm7', categoryId: 'cat_crepe_meat', name: 'كريب لحم مفروم', nameEn: 'Minced Beef Crepe',
        price: 90, cost: 44, prepTime: 11, emoji: '🥩', available: true,
        description: 'لحم مفروم متعصج متبل مع فلفل، زيتون وجبن موتزاريلا',
        sizes: crepeSizes(90, 110, 130), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_meat', qty: 0.15 }, { invId: 'inv_mozz', qty: 0.08 }]
      },
      {
        id: 'cm8', categoryId: 'cat_crepe_meat', name: 'كريب سجق شرقي', nameEn: 'Oriental Sausage Crepe',
        price: 85, cost: 40, prepTime: 10, emoji: '🌭', available: true,
        description: 'سجق بلدي متبل مع طماطم وفلفل ألوان وموتزاريلا غنية',
        sizes: crepeSizes(85, 105, 125), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_sausage', qty: 0.15 }, { invId: 'inv_mozz', qty: 0.08 }]
      },
      {
        id: 'cm9', categoryId: 'cat_crepe_meat', name: 'كريب بسطرمة بالجبن', nameEn: 'Pastrami & Cheese Crepe',
        price: 95, cost: 46, prepTime: 10, emoji: '🥓', available: true,
        description: 'شرائح بسطرمة بلدي مع مشكل جبن موتزاريلا ورومي وطماطم',
        sizes: crepeSizes(95, 115, 135), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_pastrami', qty: 0.1 }, { invId: 'inv_mozz', qty: 0.1 }]
      },
      {
        id: 'cm10', categoryId: 'cat_crepe_meat', name: 'كريب كفتة مشوية', nameEn: 'Grilled Kofta Crepe',
        price: 90, cost: 43, prepTime: 12, emoji: '🍢', available: true,
        description: 'كفتة لحم مشوية مع طحينة، بصل مشوي، بطاطس وجبن',
        sizes: crepeSizes(90, 110, 130), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_meat', qty: 0.16 }]
      },
      {
        id: 'cm11', categoryId: 'cat_crepe_meat', name: 'كريب شاورما لحم', nameEn: 'Beef Shawarma Crepe',
        price: 100, cost: 49, prepTime: 11, emoji: '🌯', available: true,
        description: 'شاورما لحم طازجة بالطحينة والبقدونس والموتزاريلا',
        sizes: crepeSizes(100, 120, 145), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_meat', qty: 0.18 }]
      },
      {
        id: 'cm12', categoryId: 'cat_crepe_meat', name: 'كريب مكس لحوم سوبر', nameEn: 'Super Mixed Meat Crepe',
        price: 115, cost: 56, prepTime: 13, emoji: '🔥', available: true,
        description: 'توليفة فاخرة: سجق، بسطرمة، لحم مفروم، فراخ كريسبي ومكس جبن',
        sizes: crepeSizes(115, 140, 165), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_meat', qty: 0.12 }, { invId: 'inv_sausage', qty: 0.08 }, { invId: 'inv_mozz', qty: 0.1 }]
      },

      // --- كريب جبن وإضافات ---
      {
        id: 'cc1', categoryId: 'cat_crepe_cheese', name: 'كريب مشكل جبن', nameEn: 'Mixed Cheese Crepe',
        price: 70, cost: 30, prepTime: 7, emoji: '🧀', available: true,
        description: 'موتزاريلا، شيدر، رومي وكيري سايحين داخل كريب مقرمش',
        sizes: crepeSizes(70, 85, 100), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_mozz', qty: 0.14 }]
      },
      {
        id: 'cc2', categoryId: 'cat_crepe_cheese', name: 'كريب موتزاريلا وزيتون', nameEn: 'Mozzarella & Olives Crepe',
        price: 65, cost: 28, prepTime: 7, emoji: '🫒', available: true,
        description: 'موتزاريلا مطاطة مع زيتون أسود وأخضر وفلفل ألوان',
        sizes: crepeSizes(65, 80, 95), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_mozz', qty: 0.12 }]
      },
      {
        id: 'cc3', categoryId: 'cat_crepe_cheese', name: 'كريب بطاطس بالجبن', nameEn: 'Cheese Fries Crepe',
        price: 60, cost: 24, prepTime: 7, emoji: '🍟', available: true,
        description: 'بطاطس مقرمشة مع صوص شيدر دافئ وموتزاريلا وكاتشب',
        sizes: crepeSizes(60, 75, 90), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_potato', qty: 0.2 }, { invId: 'inv_mozz', qty: 0.06 }]
      },
      {
        id: 'cc4', categoryId: 'cat_crepe_cheese', name: 'كريب مشروم وجبن شيدر', nameEn: 'Mushroom & Cheddar Crepe',
        price: 75, cost: 33, prepTime: 8, emoji: '🍄', available: true,
        description: 'مشروم سوتيه طازج مع جبن شيدر وموتزاريلا وزيتون',
        sizes: crepeSizes(75, 90, 105), modifiers: CREPE_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_mozz', qty: 0.1 }]
      },

      // --- بيتزا إيطالي وشرقي (جميع الأحجام والأشكال) ---
      {
        id: 'pz1', categoryId: 'cat_pizza', name: 'بيتزا مارغريتا', nameEn: 'Margherita Pizza',
        price: 90, cost: 36, prepTime: 12, emoji: '🍕', available: true,
        description: 'صلصة طماطم إيطالية، جبن موتزاريلا غني، ريحان وزيت زيتون',
        sizes: pizzaSizes(90, 125, 160, 205), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_mozz', qty: 0.15 }]
      },
      {
        id: 'pz2', categoryId: 'cat_pizza', name: 'بيتزا مشكل جبن', nameEn: 'Four Cheese Pizza',
        price: 110, cost: 48, prepTime: 13, emoji: '🧀', available: true,
        description: 'موتزاريلا، شيدر، رومي وكريمي تشيز لعشاق الجبن',
        sizes: pizzaSizes(110, 150, 190, 240), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_mozz', qty: 0.22 }]
      },
      {
        id: 'pz3', categoryId: 'cat_pizza', name: 'بيتزا بيبروني', nameEn: 'Pepperoni Pizza',
        price: 115, cost: 50, prepTime: 13, emoji: '🍕', available: true,
        description: 'شرائح بيبروني بقري فاخر مع موتزاريلا وصلصة إيطالية',
        sizes: pizzaSizes(115, 155, 195, 245), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_pepperoni', qty: 0.1 }, { invId: 'inv_mozz', qty: 0.16 }]
      },
      {
        id: 'pz4', categoryId: 'cat_pizza', name: 'بيتزا سوبر سوبريم', nameEn: 'Super Supreme Pizza',
        price: 125, cost: 58, prepTime: 15, emoji: '🍕', available: true,
        description: 'لحم مفروم، بيبروني، سجق، فلفل ألوان، مشروم وزيتون وموتزاريلا',
        sizes: pizzaSizes(125, 170, 215, 270), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_meat', qty: 0.1 }, { invId: 'inv_pepperoni', qty: 0.06 }, { invId: 'inv_mozz', qty: 0.17 }]
      },
      {
        id: 'pz5', categoryId: 'cat_pizza', name: 'بيتزا تشيكن رانش', nameEn: 'Chicken Ranch Pizza',
        price: 120, cost: 54, prepTime: 14, emoji: '🍗', available: true,
        description: 'دجاج مشوي، صوص رانش كريمي، فلفل ألوان، زيتون وموتزاريلا',
        sizes: pizzaSizes(120, 165, 210, 265), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_chicken', qty: 0.15 }, { invId: 'inv_mozz', qty: 0.16 }]
      },
      {
        id: 'pz6', categoryId: 'cat_pizza', name: 'بيتزا فراخ باربيكيو', nameEn: 'BBQ Chicken Pizza',
        price: 120, cost: 52, prepTime: 14, emoji: '🔥', available: true,
        description: 'دجاج متبل بصوص الباربيكيو المدخن، بصل أحمر وموتزاريلا',
        sizes: pizzaSizes(120, 160, 205, 255), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_chicken', qty: 0.15 }, { invId: 'inv_mozz', qty: 0.16 }]
      },
      {
        id: 'pz7', categoryId: 'cat_pizza', name: 'بيتزا شاورما فراخ', nameEn: 'Chicken Shawarma Pizza',
        price: 115, cost: 50, prepTime: 14, emoji: '🍕', available: true,
        description: 'شاورما فراخ شرقية مع فلفل ألوان، طماطم وصوص ثومية خفيف',
        sizes: pizzaSizes(115, 155, 195, 245), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_chicken', qty: 0.14 }, { invId: 'inv_mozz', qty: 0.15 }]
      },
      {
        id: 'pz8', categoryId: 'cat_pizza', name: 'بيتزا لحم مفروم', nameEn: 'Minced Beef Pizza',
        price: 115, cost: 54, prepTime: 14, emoji: '🥩', available: true,
        description: 'لحم مفروم بلدي مع طماطم وفلفل وزيتون وموتزاريلا',
        sizes: pizzaSizes(115, 155, 195, 245), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_meat', qty: 0.14 }, { invId: 'inv_mozz', qty: 0.15 }]
      },
      {
        id: 'pz9', categoryId: 'cat_pizza', name: 'بيتزا سجق شرقي', nameEn: 'Oriental Sausage Pizza',
        price: 110, cost: 50, prepTime: 14, emoji: '🌭', available: true,
        description: 'سجق شرقي بلدي، طماطم، فلفل ألوان، زيتون ومكس جبن',
        sizes: pizzaSizes(110, 150, 190, 240), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_sausage', qty: 0.14 }, { invId: 'inv_mozz', qty: 0.15 }]
      },
      {
        id: 'pz10', categoryId: 'cat_pizza', name: 'بيتزا بسطرمة شرقي', nameEn: 'Pastrami Oriental Pizza',
        price: 120, cost: 55, prepTime: 14, emoji: '🥓', available: true,
        description: 'بسطرمة بلدي مع فلفل، طماطم، زيتون وموتزاريلا (مع خيار البيض)',
        sizes: pizzaSizes(120, 165, 210, 260), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_pastrami', qty: 0.1 }, { invId: 'inv_mozz', qty: 0.16 }]
      },
      {
        id: 'pz11', categoryId: 'cat_pizza', name: 'بيتزا تونة', nameEn: 'Tuna Pizza',
        price: 115, cost: 50, prepTime: 13, emoji: '🐟', available: true,
        description: 'قطع تونة صافية مع بصل، فلفل ألوان، زيتون وموتزاريلا',
        sizes: pizzaSizes(115, 155, 195, 245), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_mozz', qty: 0.14 }]
      },
      {
        id: 'pz12', categoryId: 'cat_pizza', name: 'بيتزا سي فود مكس', nameEn: 'Seafood Mix Pizza',
        price: 145, cost: 72, prepTime: 16, emoji: '🦐', available: true,
        description: 'جمبري، كاليماري وكابوريا مع صوص أبيض وموتزاريلا',
        sizes: pizzaSizes(145, 195, 245, 310), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_mozz', qty: 0.16 }]
      },
      {
        id: 'pz13', categoryId: 'cat_pizza', name: 'بيتزا خضروات ومشروم', nameEn: 'Veggie & Mushroom Pizza',
        price: 95, cost: 38, prepTime: 12, emoji: '🥦', available: true,
        description: 'فلفل ألوان، مشروم طازج، بصل، طماطم، زيتون وموتزاريلا',
        sizes: pizzaSizes(95, 130, 170, 215), modifiers: PIZZA_EXTRAS,
        recipe: [{ invId: 'inv_flour', qty: 0.25 }, { invId: 'inv_mozz', qty: 0.14 }]
      },

      // --- كريب حلو ---
      {
        id: 'cs1', categoryId: 'cat_crepe_sweet', name: 'كريب نوتيلا كلاسيك', nameEn: 'Classic Nutella Crepe',
        price: 65, cost: 28, prepTime: 6, emoji: '🍫', available: true,
        description: 'شوكولاتة نوتيلا غنية مع رشة سكر بودرة',
        sizes: sweetSizes(65, 75, 95), modifiers: SWEET_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_nutella', qty: 0.08 }]
      },
      {
        id: 'cs2', categoryId: 'cat_crepe_sweet', name: 'كريب نوتيلا موز وفراولة', nameEn: 'Nutella Banana Strawberry',
        price: 75, cost: 34, prepTime: 7, emoji: '🍓', available: true,
        description: 'نوتيلا أصلية مع شرائح موز وفراولة طازجة',
        sizes: sweetSizes(75, 85, 110), modifiers: SWEET_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_nutella', qty: 0.08 }]
      },
      {
        id: 'cs3', categoryId: 'cat_crepe_sweet', name: 'كريب لوتس بيسكوف', nameEn: 'Lotus Biscoff Crepe',
        price: 75, cost: 35, prepTime: 7, emoji: '🍪', available: true,
        description: 'زبدة وبسكويت لوتس أصلي مع صوص كراميل خفيف',
        sizes: sweetSizes(75, 85, 110), modifiers: SWEET_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }]
      },
      {
        id: 'cs4', categoryId: 'cat_crepe_sweet', name: 'كريب أوريو وشوكولاتة', nameEn: 'Oreo Chocolate Crepe',
        price: 70, cost: 31, prepTime: 7, emoji: '🍫', available: true,
        description: 'قطع أوريو مقرمشة مع صوص شوكولاتة بيضاء وغامقة',
        sizes: sweetSizes(70, 80, 100), modifiers: SWEET_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_nutella', qty: 0.06 }]
      },
      {
        id: 'cs5', categoryId: 'cat_crepe_sweet', name: 'كريب مكس شوكولاتة وبندق', nameEn: 'Mixed Choco & Hazelnut',
        price: 80, cost: 37, prepTime: 7, emoji: '🌰', available: true,
        description: 'نوتيلا، شوكولاتة بيضاء، بندق محمص وصوص كيندر',
        sizes: sweetSizes(80, 95, 115), modifiers: SWEET_EXTRAS,
        recipe: [{ invId: 'inv_crepe_mix', qty: 1 }, { invId: 'inv_nutella', qty: 0.09 }]
      },

      // --- قسم السخن (مقبلات سخنة + فطائر وحواوشي + مكرونات فرن + مشروبات ساخنة) ---
      {
        id: 'h1', categoryId: 'cat_hot', name: 'باكت بطاطس مقلية', nameEn: 'Crispy French Fries',
        price: 30, cost: 12, prepTime: 5, emoji: '🍟', available: true,
        description: 'بطاطس ذهبية مقرمشة متبلة ببهارات المطعم',
        sizes: [{ name: 'صغير', price: 30 }, { name: 'كبير', price: 45 }],
        modifiers: [{ name: 'بهارات جبن', price: 5 }, { name: 'صوص شيدر', price: 15 }],
        recipe: [{ invId: 'inv_potato', qty: 0.25 }]
      },
      {
        id: 'h2', categoryId: 'cat_hot', name: 'بطاطس بالجبن والهلابينو', nameEn: 'Loaded Cheese Fries',
        price: 55, cost: 24, prepTime: 7, emoji: '🧀', available: true,
        description: 'بطاطس مقلية مغطاة بصوص الشيدر الساخن وهلابينو',
        sizes: [{ name: 'وسط', price: 55 }, { name: 'كبير', price: 75 }],
        modifiers: [{ name: 'إضافة فراخ كريسبي', price: 25 }, { name: 'إضافة لحم مفروم', price: 25 }],
        recipe: [{ invId: 'inv_potato', qty: 0.3 }, { invId: 'inv_mozz', qty: 0.08 }]
      },
      {
        id: 'h3', categoryId: 'cat_hot', name: 'أصابع موتزاريلا (6 قطع)', nameEn: 'Mozzarella Sticks',
        price: 65, cost: 28, prepTime: 6, emoji: '🧈', available: true,
        description: 'أصابع موتزاريلا مقرمشة تقدم مع صوص مارينارا ساخن',
        sizes: [{ name: '6 قطع', price: 65 }, { name: '10 قطع', price: 95 }],
        modifiers: [{ name: 'صوص رانش', price: 12 }],
        recipe: [{ invId: 'inv_mozz', qty: 0.14 }]
      },
      {
        id: 'h4', categoryId: 'cat_hot', name: 'حلقات بصل مقرمشة', nameEn: 'Onion Rings',
        price: 45, cost: 18, prepTime: 5, emoji: '🧅', available: true,
        description: 'حلقات بصل ذهبية تقدم ساخنة مع صوص باربيكيو',
        sizes: [], modifiers: [{ name: 'صوص شيدر', price: 12 }], recipe: []
      },
      {
        id: 'h5', categoryId: 'cat_hot', name: 'حواوشي إسكندراني بالجبن', nameEn: 'Alexandrian Cheese Hawawshi',
        price: 65, cost: 30, prepTime: 13, emoji: '🥙', available: true,
        description: 'عجينة مخبوزة طازجة محشوة لحم مفروم متبل وموتزاريلا',
        sizes: [{ name: 'عادي', price: 65 }, { name: 'دبل لحم وجبن', price: 85 }],
        modifiers: [{ name: 'إضافة سجق', price: 20 }, { name: 'حار', price: 0 }],
        recipe: [{ invId: 'inv_flour', qty: 0.2 }, { invId: 'inv_meat', qty: 0.15 }, { invId: 'inv_mozz', qty: 0.06 }]
      },
      {
        id: 'h6', categoryId: 'cat_hot', name: 'فطيرة شرقي سجق وجبن', nameEn: 'Oriental Sausage Pie',
        price: 110, cost: 50, prepTime: 16, emoji: '🥧', available: true,
        description: 'فطيرة شرقي مورقة محشوة سجق بلدي، فلفل ومكس جبن',
        sizes: [{ name: 'وسط', price: 110 }, { name: 'كبير', price: 150 }],
        modifiers: [{ name: 'وش بيتزا', price: 25 }],
        recipe: [{ invId: 'inv_flour', qty: 0.3 }, { invId: 'inv_sausage', qty: 0.16 }, { invId: 'inv_mozz', qty: 0.12 }]
      },
      {
        id: 'h7', categoryId: 'cat_hot', name: 'فطيرة شرقي بسطرمة وجبن', nameEn: 'Oriental Pastrami Pie',
        price: 120, cost: 56, prepTime: 16, emoji: '🥧', available: true,
        description: 'فطيرة شرقي ساخنة بالبسطرمة البلدية ومشكل الجبن',
        sizes: [{ name: 'وسط', price: 120 }, { name: 'كبير', price: 160 }],
        modifiers: [{ name: 'وش بيتزا', price: 25 }],
        recipe: [{ invId: 'inv_flour', qty: 0.3 }, { invId: 'inv_pastrami', qty: 0.12 }, { invId: 'inv_mozz', qty: 0.12 }]
      },
      {
        id: 'h8', categoryId: 'cat_hot', name: 'مكرونة نجرسكو فراخ', nameEn: 'Chicken Negresco Pasta',
        price: 95, cost: 42, prepTime: 15, emoji: '🍝', available: true,
        description: 'طاجن مكرونة بالوايت صوص، قطع فراخ، مشروم ووش موتزاريلا محمر',
        sizes: [{ name: 'طاجن وسط', price: 95 }, { name: 'طاجن كبير', price: 130 }],
        modifiers: [{ name: 'إكسترا جبن', price: 20 }],
        recipe: [{ invId: 'inv_pasta', qty: 0.2 }, { invId: 'inv_chicken', qty: 0.14 }, { invId: 'inv_mozz', qty: 0.1 }]
      },
      {
        id: 'h9', categoryId: 'cat_hot', name: 'مكرونة وايت صوص بالمشروم', nameEn: 'White Sauce Mushroom Pasta',
        price: 85, cost: 36, prepTime: 12, emoji: '🍝', available: true,
        description: 'مكرونة بيني بالكريمة والمشروم الطازج والجبن',
        sizes: [{ name: 'وسط', price: 85 }, { name: 'كبير', price: 120 }],
        modifiers: [{ name: 'إضافة فراخ', price: 25 }],
        recipe: [{ invId: 'inv_pasta', qty: 0.2 }, { invId: 'inv_mozz', qty: 0.08 }]
      },
      {
        id: 'h10', categoryId: 'cat_hot', name: 'طاجن مكرونة سجق وبسطرمة', nameEn: 'Baked Sausage Pasta',
        price: 100, cost: 45, prepTime: 15, emoji: '🍲', available: true,
        description: 'طاجن فرن ساخن بصوص الطماطم أو الكريمة وموتزاريلا ذائبة',
        sizes: [{ name: 'وسط', price: 100 }, { name: 'كبير', price: 135 }],
        modifiers: [{ name: 'سبايسي', price: 0 }, { name: 'إكسترا جبن', price: 20 }],
        recipe: [{ invId: 'inv_pasta', qty: 0.2 }, { invId: 'inv_sausage', qty: 0.12 }, { invId: 'inv_pastrami', qty: 0.06 }]
      },
      {
        id: 'h11', categoryId: 'cat_hot', name: 'شاي أحمر / بالنعناع', nameEn: 'Hot Tea',
        price: 15, cost: 4, prepTime: 3, emoji: '🍵', available: true,
        description: 'شاي سخن يقدم مع نعناع طازج أو ليمون',
        sizes: [{ name: 'كوب', price: 15 }, { name: 'براد صغير', price: 30 }],
        modifiers: [{ name: 'نعناع طازج', price: 0 }, { name: 'بدون سكر', price: 0 }], recipe: [{ invId: 'inv_cups', qty: 1 }]
      },
      {
        id: 'h12', categoryId: 'cat_hot', name: 'قهوة تركي', nameEn: 'Turkish Coffee',
        price: 25, cost: 8, prepTime: 4, emoji: '☕', available: true,
        description: 'قهوة تركي مظبوطة على الرمل بالوش الذهبي',
        sizes: [{ name: 'سينجل', price: 25 }, { name: 'دبل', price: 40 }],
        modifiers: [{ name: 'سادة', price: 0 }, { name: 'على الريحة', price: 0 }, { name: 'مظبوط', price: 0 }, { name: 'زيادة', price: 0 }],
        recipe: [{ invId: 'inv_coffee', qty: 0.02 }, { invId: 'inv_cups', qty: 1 }]
      },
      {
        id: 'h13', categoryId: 'cat_hot', name: 'نسكافيه كلاسيك / جولد', nameEn: 'Nescafe',
        price: 30, cost: 10, prepTime: 3, emoji: '☕', available: true,
        description: 'نسكافيه سخن بالحليب أو بلاك',
        sizes: [], modifiers: [{ name: 'بلاك', price: 0 }, { name: 'باللبن', price: 5 }],
        recipe: [{ invId: 'inv_coffee', qty: 0.015 }, { invId: 'inv_cups', qty: 1 }]
      },
      {
        id: 'h14', categoryId: 'cat_hot', name: 'كابتشينو / لاتيه سخن', nameEn: 'Hot Cappuccino / Latte',
        price: 40, cost: 14, prepTime: 4, emoji: '☕', available: true,
        description: 'إسبريسو غني مع حليب مبخر وفوم كريمي',
        sizes: [], modifiers: [{ name: 'فانيليا / كراميل', price: 10 }],
        recipe: [{ invId: 'inv_coffee', qty: 0.02 }, { invId: 'inv_cups', qty: 1 }]
      },
      {
        id: 'h15', categoryId: 'cat_hot', name: 'هوت شوكليت بالمارشميلو', nameEn: 'Hot Chocolate',
        price: 45, cost: 17, prepTime: 4, emoji: '🍫', available: true,
        description: 'شوكولاتة ساخنة كريمية مغطاة بالمارشميلو',
        sizes: [], modifiers: [{ name: 'ويبد كريم', price: 10 }], recipe: [{ invId: 'inv_cups', qty: 1 }]
      },
      {
        id: 'h16', categoryId: 'cat_hot', name: 'سحلب بالمكسرات والقرفة', nameEn: 'Hot Sahlab',
        price: 40, cost: 15, prepTime: 5, emoji: '🥛', available: true,
        description: 'سحلب دافئ بالقرفة، جوز الهند والمكسرات المحمصة',
        sizes: [], modifiers: [{ name: 'مكسرات زيادة', price: 12 }], recipe: [{ invId: 'inv_cups', qty: 1 }]
      }
    ];

    const tables = [
      { id: 'T1', number: 'T1', name: 'طاولة 1', capacity: 2, zone: 'صالة رئيسية', status: 'available', activeOrderId: null, reservation: null },
      { id: 'T2', number: 'T2', name: 'طاولة 2', capacity: 4, zone: 'صالة رئيسية', status: 'occupied', activeOrderId: 'ord_live_1', reservation: null },
      { id: 'T3', number: 'T3', name: 'طاولة 3', capacity: 4, zone: 'صالة رئيسية', status: 'available', activeOrderId: null, reservation: null },
      { id: 'T4', number: 'T4', name: 'طاولة 4', capacity: 6, zone: 'عائلات', status: 'occupied', activeOrderId: 'ord_live_2', reservation: null },
      { id: 'T5', number: 'T5', name: 'طاولة 5', capacity: 6, zone: 'عائلات', status: 'reserved', activeOrderId: null, reservation: { name: 'أحمد حسن', phone: '01012345678', guests: 5, time: '20:30' } },
      { id: 'T6', number: 'T6', name: 'طاولة 6', capacity: 4, zone: 'خارجي', status: 'cleaning', activeOrderId: null, reservation: null },
      { id: 'T7', number: 'T7', name: 'طاولة 7', capacity: 2, zone: 'خارجي', status: 'available', activeOrderId: null, reservation: null },
      { id: 'T8', number: 'T8', name: 'طاولة VIP', capacity: 8, zone: 'VIP', status: 'available', activeOrderId: null, reservation: null }
    ];

    const suppliers = [
      { id: 'sup_1', name: 'مزارع الخير للدواجن واللحوم', contact: 'محمود علي', phone: '01011122334', category: 'لحوم ودواجن', balance: 2800, notes: 'توريد يومي صباحاً' },
      { id: 'sup_2', name: 'شركة المراعي للألبان والموتزاريلا', contact: 'كريم سعيد', phone: '01144455667', category: 'جبن وموتزاريلا', balance: 1550, notes: 'دفع أسبوعي' },
      { id: 'sup_3', name: 'مطاحن الدلتا للدقيق والمكرونة', contact: 'هشام نبيل', phone: '01277788990', category: 'دقيق ومكرونة', balance: 0, notes: '' },
      { id: 'sup_4', name: 'النيل للتغليف والبن والمشروبات', contact: 'ياسر طارق', phone: '01599900112', category: 'مشروبات وتغليف', balance: 750, notes: '' }
    ];

    const inventory = [
      { id: 'inv_flour', name: 'دقيق بيتزا فاخر', sku: 'FLR-01', unit: 'كجم', qty: 42, minQty: 15, costPerUnit: 24, supplierId: 'sup_3' },
      { id: 'inv_crepe_mix', name: 'عجينة كريب جاهزة / خام', sku: 'CRP-01', unit: 'قطعة', qty: 110, minQty: 40, costPerUnit: 6, supplierId: 'sup_3' },
      { id: 'inv_mozz', name: 'جبن موتزاريلا طبيعي', sku: 'MOZ-01', unit: 'كجم', qty: 7.5, minQty: 12, costPerUnit: 175, supplierId: 'sup_2' },
      { id: 'inv_chicken', name: 'صدور دجاج متبلة', sku: 'CHK-01', unit: 'كجم', qty: 14, minQty: 10, costPerUnit: 155, supplierId: 'sup_1' },
      { id: 'inv_meat', name: 'لحم مفروم وشاورما', sku: 'MET-01', unit: 'كجم', qty: 9.2, minQty: 8, costPerUnit: 310, supplierId: 'sup_1' },
      { id: 'inv_sausage', name: 'سجق شرقي بلدي', sku: 'SAU-01', unit: 'كجم', qty: 4.5, minQty: 7, costPerUnit: 240, supplierId: 'sup_1' },
      { id: 'inv_pastrami', name: 'بسطرمة بلدي شرائح', sku: 'PAS-01', unit: 'كجم', qty: 3.2, minQty: 4, costPerUnit: 420, supplierId: 'sup_1' },
      { id: 'inv_pepperoni', name: 'بيبروني بقري فاخر', sku: 'PEP-01', unit: 'كجم', qty: 5.5, minQty: 4, costPerUnit: 280, supplierId: 'sup_1' },
      { id: 'inv_nutella', name: 'شوكولاتة نوتيلا', sku: 'NUT-01', unit: 'كجم', qty: 6, minQty: 3, costPerUnit: 290, supplierId: 'sup_4' },
      { id: 'inv_potato', name: 'بطاطس مجمدة فارم', sku: 'POT-01', unit: 'كجم', qty: 24, minQty: 12, costPerUnit: 45, supplierId: 'sup_4' },
      { id: 'inv_pasta', name: 'مكرونة بيني / نجرسكو', sku: 'PST-01', unit: 'كجم', qty: 15, minQty: 8, costPerUnit: 38, supplierId: 'sup_3' },
      { id: 'inv_coffee', name: 'بن تركي ونسكافيه', sku: 'COF-01', unit: 'كجم', qty: 2.8, minQty: 2, costPerUnit: 360, supplierId: 'sup_4' },
      { id: 'inv_cups', name: 'أكواب سخن وعلب بيتزا/كريب', sku: 'PKG-01', unit: 'قطعة', qty: 240, minQty: 100, costPerUnit: 3.5, supplierId: 'sup_4' }
    ];

    const stockLogs = [
      { id: 'log_1', invId: 'inv_flour', type: 'in', qty: 25, note: 'فاتورة توريد صباحية #502', date: timeAgoISO(210) },
      { id: 'log_2', invId: 'inv_mozz', type: 'out', qty: 4.5, note: 'تجهيز قسم البيتزا والكريب', date: timeAgoISO(120) },
      { id: 'log_3', invId: 'inv_sausage', type: 'out', qty: 2.0, note: 'استهلاك قسم السخن والكريب', date: timeAgoISO(65) }
    ];

    const expenses = [
      { id: 'exp_1', title: 'توريد موتزاريلا وأجبان', category: 'مشتريات', amount: 1450, date: todayISO(0), paymentMethod: 'cash', supplierId: 'sup_2', note: '' },
      { id: 'exp_2', title: 'فاتورة كهرباء وغاز الأفران', category: 'كهرباء ومياه', amount: 820, date: todayISO(-1), paymentMethod: 'card', supplierId: '', note: '' },
      { id: 'exp_3', title: 'صيانة جريل الكريب', category: 'صيانة', amount: 450, date: todayISO(-2), paymentMethod: 'cash', supplierId: '', note: 'ضبط الحرارة' },
      { id: 'exp_4', title: 'علب بيتزا وورق كريب مطبوع', category: 'مشتريات', amount: 680, date: todayISO(-3), paymentMethod: 'cash', supplierId: 'sup_4', note: '' },
      { id: 'exp_5', title: 'مصروفات دليفري وبنزين', category: 'توصيل', amount: 340, date: todayISO(-4), paymentMethod: 'cash', supplierId: '', note: '' },
      { id: 'exp_6', title: 'يوميات عمالة ومساعدين', category: 'رواتب', amount: 1800, date: todayISO(-5), paymentMethod: 'transfer', supplierId: '', note: '' }
    ];

    const makeOrder = (opts) => {
      const subtotal = opts.items.reduce((s, it) => s + it.unitPrice * it.qty, 0);
      const discount = opts.discount || 0;
      const taxable = Math.max(0, subtotal - discount);
      const tax = Math.round(taxable * 0.14 * 100) / 100;
      const deliveryFee = opts.type === 'delivery' ? 25 : 0;
      const total = Math.round((taxable + tax + deliveryFee) * 100) / 100;
      return {
        id: opts.id, number: opts.number, type: opts.type,
        tableId: opts.tableId || null,
        customerName: opts.customerName || '',
        customerPhone: opts.customerPhone || '',
        customerAddress: opts.customerAddress || '',
        items: opts.items,
        subtotal: Math.round(subtotal * 100) / 100,
        discount, tax, deliveryFee, total,
        paymentMethod: opts.paymentMethod || 'cash',
        paymentStatus: opts.paymentStatus || 'paid',
        kitchenStatus: opts.kitchenStatus || 'served',
        createdAt: opts.createdAt,
        paidAt: opts.paymentStatus === 'paid' ? opts.createdAt : null,
        note: opts.note || ''
      };
    };

    const orders = [
      makeOrder({
        id: 'ord_live_1', number: 2011, type: 'dinein', tableId: 'T2',
        paymentStatus: 'unpaid', kitchenStatus: 'preparing', createdAt: timeAgoISO(11),
        items: [
          { menuId: 'pz4', name: 'بيتزا سوبر سوبريم — كبير (L)', qty: 1, unitPrice: 250, mods: ['أطراف محشية جبن'], note: 'مقرمشة من الأطراف' },
          { menuId: 'cm1', name: 'كريب فراخ كريسبي — رول سوبر', qty: 1, unitPrice: 125, mods: [], note: '' },
          { menuId: 'h12', name: 'قهوة تركي — دبل', qty: 2, unitPrice: 40, mods: ['مظبوط'], note: '' }
        ]
      }),
      makeOrder({
        id: 'ord_live_2', number: 2012, type: 'qr', tableId: 'T4', customerName: 'طاولة العائلات',
        paymentStatus: 'unpaid', kitchenStatus: 'new', createdAt: timeAgoISO(4),
        items: [
          { menuId: 'pz5', name: 'بيتزا تشيكن رانش — فاميلي (XL)', qty: 1, unitPrice: 265, mods: [], note: '' },
          { menuId: 'cm12', name: 'كريب مكس لحوم سوبر — مثلث كبير', qty: 2, unitPrice: 160, mods: ['إكسترا موتزاريلا'], note: '' },
          { menuId: 'h2', name: 'بطاطس بالجبن والهلابينو — كبير', qty: 1, unitPrice: 75, mods: [], note: '' }
        ]
      }),
      makeOrder({
        id: 'ord_live_3', number: 2013, type: 'delivery', customerName: 'كريم محمد', customerPhone: '01099887766', customerAddress: 'شارع التحرير - عمارة 18',
        paymentStatus: 'paid', paymentMethod: 'card', kitchenStatus: 'ready', createdAt: timeAgoISO(19),
        items: [
          { menuId: 'cm8', name: 'كريب سجق شرقي — رول سوبر', qty: 2, unitPrice: 125, mods: [], note: '' },
          { menuId: 'cs1', name: 'كريب نوتيلا كلاسيك — سوبر دبل', qty: 1, unitPrice: 95, mods: [], note: '' },
          { menuId: 'h3', name: 'أصابع موتزاريلا (6 قطع) — 6 قطع', qty: 1, unitPrice: 65, mods: [], note: '' }
        ]
      }),
      makeOrder({
        id: 'ord_h1', number: 2010, type: 'dinein', tableId: 'T1', paymentMethod: 'card', createdAt: timeAgoISO(90),
        items: [{ menuId: 'pz3', name: 'بيتزا بيبروني — وسط (M)', qty: 2, unitPrice: 155, mods: [], note: '' }, { menuId: 'h14', name: 'كابتشينو / لاتيه سخن', qty: 2, unitPrice: 40, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h2', number: 2009, type: 'takeaway', paymentMethod: 'cash', createdAt: timeAgoISO(160),
        items: [{ menuId: 'cm2', name: 'كريب زنجر سبايسي — مثلث كبير', qty: 3, unitPrice: 110, mods: [], note: '' }, { menuId: 'h1', name: 'باكت بطاطس مقلية — كبير', qty: 2, unitPrice: 45, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h3', number: 2008, type: 'delivery', customerName: 'منى سمير', paymentMethod: 'cash', createdAt: new Date(todayISO(-1) + 'T19:20:00').toISOString(),
        items: [{ menuId: 'pz1', name: 'بيتزا مارغريتا — كبير (L)', qty: 2, unitPrice: 160, mods: [], note: '' }, { menuId: 'h8', name: 'مكرونة نجرسكو فراخ — طاجن كبير', qty: 1, unitPrice: 130, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h4', number: 2007, type: 'dinein', tableId: 'T3', paymentMethod: 'card', createdAt: new Date(todayISO(-1) + 'T15:10:00').toISOString(),
        items: [{ menuId: 'h6', name: 'فطيرة شرقي سجق وجبن — كبير', qty: 2, unitPrice: 150, mods: [], note: '' }, { menuId: 'h11', name: 'شاي أحمر / بالنعناع — براد صغير', qty: 1, unitPrice: 30, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h5', number: 2006, type: 'qr', tableId: 'T7', paymentMethod: 'card', createdAt: new Date(todayISO(-2) + 'T20:05:00').toISOString(),
        items: [{ menuId: 'cm9', name: 'كريب بسطرمة بالجبن — رول سوبر', qty: 2, unitPrice: 135, mods: [], note: '' }, { menuId: 'cs2', name: 'كريب نوتيلا موز وفراولة — رول', qty: 2, unitPrice: 85, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h6', number: 2005, type: 'takeaway', paymentMethod: 'cash', createdAt: new Date(todayISO(-2) + 'T13:30:00').toISOString(),
        items: [{ menuId: 'pz10', name: 'بيتزا بسطرمة شرقي — كبير (L)', qty: 2, unitPrice: 210, mods: [], note: '' }, { menuId: 'h5', name: 'حواوشي إسكندراني بالجبن — دبل لحم وجبن', qty: 2, unitPrice: 85, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h7', number: 2004, type: 'dinein', tableId: 'T8', paymentMethod: 'transfer', discount: 40, createdAt: new Date(todayISO(-3) + 'T21:15:00').toISOString(),
        items: [{ menuId: 'pz12', name: 'بيتزا سي فود مكس — فاميلي (XL)', qty: 2, unitPrice: 310, mods: [], note: '' }, { menuId: 'h15', name: 'هوت شوكليت بالمارشميلو', qty: 4, unitPrice: 45, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h8', number: 2003, type: 'delivery', customerName: 'يوسف عادل', paymentMethod: 'cash', createdAt: new Date(todayISO(-4) + 'T18:45:00').toISOString(),
        items: [{ menuId: 'pz6', name: 'بيتزا فراخ باربيكيو — كبير (L)', qty: 2, unitPrice: 205, mods: [], note: '' }, { menuId: 'cc1', name: 'كريب مشكل جبن — مثلث كبير', qty: 2, unitPrice: 85, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h9', number: 2002, type: 'dinein', tableId: 'T4', paymentMethod: 'card', createdAt: new Date(todayISO(-5) + 'T20:00:00').toISOString(),
        items: [{ menuId: 'h7', name: 'فطيرة شرقي بسطرمة وجبن — كبير', qty: 2, unitPrice: 160, mods: [], note: '' }, { menuId: 'cs3', name: 'كريب لوتس بيسكوف — سوبر دبل', qty: 2, unitPrice: 110, mods: [], note: '' }]
      }),
      makeOrder({
        id: 'ord_h10', number: 2001, type: 'takeaway', paymentMethod: 'cash', createdAt: new Date(todayISO(-6) + 'T17:10:00').toISOString(),
        items: [{ menuId: 'cm1', name: 'كريب فراخ كريسبي — مثلث كبير', qty: 4, unitPrice: 105, mods: [], note: '' }, { menuId: 'h16', name: 'سحلب بالمكسرات والقرفة', qty: 3, unitPrice: 40, mods: [], note: '' }]
      })
    ];

    return {
      settings: {
        restaurantName: 'بيتزايا وكريب',
        restaurantNameEn: 'Pizzaya & Crepe',
        phone: '01000000000',
        address: 'الفرع الرئيسي — شارع الجامعة',
        taxNumber: '',
        currency: 'ج.م',
        taxEnabled: false,
        taxRate: 14,
        deliveryFee: 25,
        receiptFooter: 'بالهنا والشفا! شكراً لاختياركم بيتزايا وكريب 🍕🌯',
        logoUrl: 'assets/logo.jpg',
        lang: 'ar',
        theme: 'light',
        soundEnabled: true,
        activeRole: 'admin',
        nextOrderNumber: 2014,
        nextShiftNumber: 2,
        lastBackupAt: null
      },
      categories,
      menuItems,
      tables,
      suppliers,
      inventory,
      stockLogs,
      expenses,
      orders,
      shifts: [
        {
          id: 'sh_demo_1',
          number: 1,
          type: 'morning', // morning | evening
          status: 'closed', // open | closed
          openedById: 'usr_cashier',
          openedByName: 'كاشير الصالة',
          openedAt: new Date(todayISO(-1) + 'T09:00:00').toISOString(),
          closedAt: new Date(todayISO(-1) + 'T17:00:00').toISOString(),
          closedByName: 'كاشير الصالة',
          openingCash: 500,
          drawerExpenses: 120,
          drawerExpensesList: [{ id: 'de_1', title: 'شراء أكياس وثلج سريع', amount: 120, at: new Date(todayISO(-1) + 'T12:30:00').toISOString() }],
          cashSales: 1450,
          cardSales: 820,
          transferSales: 0,
          totalDiscounts: 20,
          totalRefunds: 0,
          cashRefunds: 0,
          ordersCount: 11,
          netSales: 2270,
          expectedCash: 1830,
          actualCash: 1830,
          variance: 0,
          note: 'تم تسليم الشفت الصباحي مطابق تماماً'
        }
      ],
      users: createDefaultUsers(),
      customers: []
    };
  }

  function ensureUsersMigrated(st) {
    if (!Array.isArray(st.users) || st.users.length === 0) {
      st.users = createDefaultUsers();
    } else {
      st.users.forEach((u) => {
        const preset = ROLE_PRESETS[u.role] || ROLE_PRESETS.cashier;
        if (!u.permissions) u.permissions = { ...preset };
        else {
          PERMISSION_KEYS.forEach((k) => {
            if (typeof u.permissions[k] !== 'boolean') u.permissions[k] = Boolean(preset[k]);
          });
        }
        if (u.role === 'admin') u.permissions = { ...ROLE_PRESETS.admin };
        if (typeof u.active !== 'boolean') u.active = true;
      });
    }
    if (!Array.isArray(st.shifts)) st.shifts = [];
    if (!Array.isArray(st.customers)) st.customers = [];
    if (!st.settings.nextShiftNumber) st.settings.nextShiftNumber = st.shifts.length + 1;
    if (typeof st.settings.lastBackupAt === 'undefined') st.settings.lastBackupAt = null;
    if (!st.settings.logoUrl || String(st.settings.logoUrl).startsWith('file://')) {
      st.settings.logoUrl = 'assets/logo.jpg';
    }
    st.orders = (st.orders || []).map((o) => {
      if (!Array.isArray(o.editHistory)) o.editHistory = [];
      return o;
    });
    return st;
  }

  let state = loadState();
  const listeners = new Set();
  let channel = null;
  let readyPromise = null;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (ev) => {
        if (ev.data && ev.data.type === 'state_updated') {
          reloadFromActiveStorage().then(() => {
            notify(ev.data.event || 'sync', ev.data.payload, true);
          });
        }
      };
    }
  } catch (e) {}

  window.addEventListener('storage', (ev) => {
    if (ev.key === STORAGE_KEY && storageEngine === 'localStorage') {
      state = loadState();
      notify('sync', null, true);
    }
  });

  async function reloadFromActiveStorage() {
    try {
      if (idbInstance) {
        const stored = await idbGet(idbInstance, IDB_KEY);
        if (stored && stored.settings && Array.isArray(stored.menuItems)) {
          state = ensureUsersMigrated(stored);
          return;
        }
      }
    } catch (e) {}
    state = loadState();
  }

  /* Async boot: opens IndexedDB & migrates existing LocalStorage automatically */
  function initStorage() {
    if (readyPromise) return readyPromise;
    readyPromise = (async () => {
      try {
        idbInstance = await openIDB();
        const existing = await idbGet(idbInstance, IDB_KEY);
        if (existing && existing.settings && Array.isArray(existing.menuItems)) {
          state = ensureUsersMigrated(existing);
        } else {
          // Migrate current state (from LocalStorage or fresh seed) into IndexedDB
          await idbSet(idbInstance, IDB_KEY, state);
        }
        storageEngine = 'indexedDB';
        lastSaveError = null;
      } catch (e) {
        storageEngine = 'localStorage';
        console.warn('IndexedDB unavailable, falling back to LocalStorage:', e);
      }
      return { engine: storageEngine };
    })();
    return readyPromise;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.menuItems)) return ensureUsersMigrated(parsed);
      }
    } catch (e) {}
    const seed = createSeedState();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(seed)); } catch (e) {}
    return seed;
  }

  function save(event = 'update', payload = null) {
    lastSaveError = null;
    if (idbInstance) {
      // Queue writes sequentially to prevent out-of-order overwrites in IndexedDB
      const snapshot = JSON.parse(JSON.stringify(state));
      saveQueue = saveQueue
        .then(() => idbSet(idbInstance, IDB_KEY, snapshot))
        .then(() => {
          if (channel) {
            try { channel.postMessage({ type: 'state_updated', event, payload }); } catch (e) {}
          }
        })
        .catch((err) => {
          lastSaveError = err ? String(err.message || err) : 'خطأ في حفظ البيانات';
          notify('save_error', { error: lastSaveError }, false);
        });
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (err) {
        lastSaveError = 'امتلأت مساحة LocalStorage! يرجى تحميل نسخة احتياطية فوراً.';
        notify('save_error', { error: lastSaveError }, false);
      }
      if (channel) {
        try { channel.postMessage({ type: 'state_updated', event, payload }); } catch (e) {}
      }
    }
    notify(event, payload, false);
  }

  function getStorageStats() {
    const json = JSON.stringify(state);
    const bytes = new Blob([json]).size;
    return {
      engine: storageEngine,
      bytes,
      kb: Math.round((bytes / 1024) * 10) / 10,
      mb: Math.round((bytes / (1024 * 1024)) * 100) / 100,
      ordersCount: (state.orders || []).length,
      shiftsCount: (state.shifts || []).length,
      lastBackupAt: state.settings.lastBackupAt || null,
      lastSaveError
    };
  }

  function notify(event, payload, fromExternal) {
    listeners.forEach((fn) => {
      try { fn(event, payload, fromExternal); } catch (e) { console.error(e); }
    });
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function get() { return state; }

  function fmtMoney(val) {
    const n = Number(val || 0);
    return `${n.toFixed(2).replace(/\.00$/, '')} ${state.settings.currency}`;
  }

  function calcTotals(items, orderType = 'dinein', discount = 0) {
    const subtotal = items.reduce((s, it) => s + Number(it.unitPrice) * Number(it.qty), 0);
    const disc = Math.min(subtotal, Math.max(0, Number(discount || 0)));
    const taxable = subtotal - disc;
    const tax = state.settings.taxEnabled ? Math.round(taxable * (Number(state.settings.taxRate || 0) / 100) * 100) / 100 : 0;
    const deliveryFee = orderType === 'delivery' ? Number(state.settings.deliveryFee || 0) : 0;
    const total = Math.round((taxable + tax + deliveryFee) * 100) / 100;
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      discount: Math.round(disc * 100) / 100,
      tax, deliveryFee, total
    };
  }

  function deductInventoryForOrder(items) {
    items.forEach((item) => {
      const m = state.menuItems.find((x) => x.id === item.menuId);
      if (!m || !Array.isArray(m.recipe)) return;
      m.recipe.forEach((r) => {
        const inv = state.inventory.find((i) => i.id === r.invId);
        if (inv) {
          const used = Math.round(r.qty * item.qty * 100) / 100;
          inv.qty = Math.max(0, Math.round((inv.qty - used) * 100) / 100);
        }
      });
    });
  }

  function getActiveShift() {
    return (state.shifts || []).find((sh) => sh.status === 'open') || null;
  }

  function calcShiftSummary(shift) {
    if (!shift) return null;
    const shiftOrders = (state.orders || []).filter((o) => o.shiftId === shift.id);
    const paid = shiftOrders.filter((o) => o.paymentStatus === 'paid');
    const refunded = shiftOrders.filter((o) => o.paymentStatus === 'refunded');

    const cashSales = Math.round(paid.filter((o) => o.paymentMethod === 'cash').reduce((s, o) => s + o.total, 0) * 100) / 100;
    const cardSales = Math.round(paid.filter((o) => o.paymentMethod === 'card').reduce((s, o) => s + o.total, 0) * 100) / 100;
    const transferSales = Math.round(paid.filter((o) => o.paymentMethod === 'transfer').reduce((s, o) => s + o.total, 0) * 100) / 100;
    const totalDiscounts = Math.round(paid.reduce((s, o) => s + (o.discount || 0), 0) * 100) / 100;
    const totalRefunds = Math.round(refunded.reduce((s, o) => s + o.total, 0) * 100) / 100;
    const cashRefunds = Math.round(refunded.filter((o) => o.paymentMethod === 'cash').reduce((s, o) => s + o.total, 0) * 100) / 100;
    const unpaidCount = shiftOrders.filter((o) => o.paymentStatus === 'unpaid' && o.kitchenStatus !== 'cancelled').length;
    const drawerExpenses = Math.round((shift.drawerExpensesList || []).reduce((s, x) => s + Number(x.amount || 0), 0) * 100) / 100;
    const netSales = Math.round((cashSales + cardSales + transferSales) * 100) / 100;
    const expectedCash = Math.round((Number(shift.openingCash || 0) + cashSales - drawerExpenses) * 100) / 100;

    return {
      shiftOrders,
      ordersCount: paid.length,
      unpaidCount,
      cashSales, cardSales, transferSales,
      totalDiscounts, totalRefunds, cashRefunds,
      drawerExpenses, netSales, expectedCash
    };
  }

  function openShift(type, openingCash, note = '') {
    const existing = getActiveShift();
    if (existing) return { ok: false, error: 'يوجد شفت مفتوح بالفعل! قم بإنهائه أولاً.' };
    const cu = getCurrentUser();
    const num = state.settings.nextShiftNumber++;
    const shift = {
      id: uid('sh'),
      number: num,
      type: type === 'evening' ? 'evening' : 'morning',
      status: 'open',
      openedById: cu ? cu.id : '',
      openedByName: cu ? cu.fullName : 'غير محدد',
      openedAt: new Date().toISOString(),
      closedAt: null,
      closedByName: '',
      openingCash: Math.max(0, Number(openingCash || 0)),
      drawerExpenses: 0,
      drawerExpensesList: [],
      cashSales: 0, cardSales: 0, transferSales: 0,
      totalDiscounts: 0, totalRefunds: 0, cashRefunds: 0,
      ordersCount: 0, netSales: 0, expectedCash: Math.max(0, Number(openingCash || 0)),
      actualCash: 0, variance: 0, note: String(note || '').trim()
    };
    state.shifts.unshift(shift);
    save('shift_opened', { shiftId: shift.id });
    return { ok: true, shift };
  }

  function addShiftDrawerExpense(shiftId, title, amount) {
    const sh = (state.shifts || []).find((x) => x.id === shiftId && x.status === 'open');
    if (!sh) return false;
    const amt = Math.max(0, Number(amount || 0));
    if (!title || amt <= 0) return false;
    if (!Array.isArray(sh.drawerExpensesList)) sh.drawerExpensesList = [];
    const exp = { id: uid('de'), title: title.trim(), amount: amt, at: new Date().toISOString() };
    sh.drawerExpensesList.unshift(exp);
    sh.drawerExpenses = Math.round(sh.drawerExpensesList.reduce((s, x) => s + Number(x.amount || 0), 0) * 100) / 100;
    // Mirror into main expenses log so monthly net profit stays accurate!
    state.expenses.unshift({
      id: uid('exp'), title: `[من درج الشفت #${sh.number}] ${exp.title}`,
      category: 'مشتريات', amount: amt, date: todayStr(),
      paymentMethod: 'cash', supplierId: '', note: `صُرف بواسطة ${getCurrentUser()?.fullName || sh.openedByName}`
    });
    save('shift_expense');
    return true;
  }

  function closeShift(shiftId, actualCash, note = '') {
    const sh = (state.shifts || []).find((x) => x.id === shiftId && x.status === 'open');
    if (!sh) return null;
    const sum = calcShiftSummary(sh);
    const cu = getCurrentUser();
    const actual = Math.max(0, Number(actualCash || 0));
    Object.assign(sh, {
      status: 'closed',
      closedAt: new Date().toISOString(),
      closedByName: cu ? cu.fullName : sh.openedByName,
      cashSales: sum.cashSales,
      cardSales: sum.cardSales,
      transferSales: sum.transferSales,
      totalDiscounts: sum.totalDiscounts,
      totalRefunds: sum.totalRefunds,
      cashRefunds: sum.cashRefunds,
      drawerExpenses: sum.drawerExpenses,
      ordersCount: sum.ordersCount,
      netSales: sum.netSales,
      expectedCash: sum.expectedCash,
      actualCash: actual,
      variance: Math.round((actual - sum.expectedCash) * 100) / 100,
      note: String(note || sh.note || '').trim()
    });
    save('shift_closed', { shiftId: sh.id });
    return sh;
  }

  function createOrder(orderData) {
    const number = state.settings.nextOrderNumber++;
    const totals = calcTotals(orderData.items, orderData.type, orderData.discount || 0);
    const cu = getCurrentUser();
    const activeShift = getActiveShift();
    const order = {
      id: uid('ord'), number,
      type: orderData.type || 'dinein',
      tableId: orderData.tableId || null,
      shiftId: activeShift ? activeShift.id : null,
      shiftType: activeShift ? activeShift.type : null,
      customerName: orderData.customerName || '',
      customerPhone: orderData.customerPhone || '',
      customerAddress: orderData.customerAddress || '',
      items: orderData.items.map((it) => ({ ...it })),
      ...totals,
      paymentMethod: orderData.paymentMethod || 'cash',
      paymentStatus: orderData.paymentStatus || 'unpaid',
      kitchenStatus: orderData.kitchenStatus || 'new',
      createdAt: new Date().toISOString(),
      paidAt: orderData.paymentStatus === 'paid' ? new Date().toISOString() : null,
      createdBy: orderData.createdBy || (cu ? cu.fullName : (orderData.type === 'qr' ? 'عميل QR' : 'النظام')),
      createdByUsername: cu ? cu.username : '',
      editHistory: [],
      note: orderData.note || ''
    };
    state.orders.unshift(order);

    if (order.tableId && order.paymentStatus !== 'paid') {
      const tbl = state.tables.find((t) => t.id === order.tableId);
      if (tbl) { tbl.status = 'occupied'; tbl.activeOrderId = order.id; }
    }

    deductInventoryForOrder(order.items);
    save('new_order', { orderId: order.id, number: order.number, source: order.type });
    return order;
  }

  function updateOrderKitchenStatus(orderId, status) {
    const ord = state.orders.find((o) => o.id === orderId);
    if (!ord) return;
    ord.kitchenStatus = status;
    save('order_status', { orderId, status });
  }

  function settleOrder(orderId, paymentMethod) {
    const ord = state.orders.find((o) => o.id === orderId);
    if (!ord) return null;
    ord.paymentStatus = 'paid';
    ord.paymentMethod = paymentMethod || 'cash';
    ord.paidAt = new Date().toISOString();
    const activeShift = getActiveShift();
    if (!ord.shiftId && activeShift) {
      ord.shiftId = activeShift.id;
      ord.shiftType = activeShift.type;
    }
    if (ord.tableId) {
      const tbl = state.tables.find((t) => t.id === ord.tableId);
      if (tbl && tbl.activeOrderId === ord.id) { tbl.activeOrderId = null; tbl.status = 'cleaning'; }
    }
    save('order_paid', { orderId });
    return ord;
  }

  function updateOrder(orderId, updates, reason) {
    const ord = state.orders.find((o) => o.id === orderId);
    if (!ord) return null;
    const cu = getCurrentUser();
    const oldTotal = ord.total;
    const oldPay = ord.paymentMethod;
    const oldItemsCount = ord.items.reduce((s, x) => s + Number(x.qty), 0);

    const newItems = (updates.items || ord.items).map((it) => ({ ...it }));
    const newType = updates.type || ord.type;
    const newDisc = Math.max(0, Number(updates.discount ?? ord.discount ?? 0));
    const totals = calcTotals(newItems, newType, newDisc);

    if (!Array.isArray(ord.editHistory)) ord.editHistory = [];
    ord.editHistory.unshift({
      editedAt: new Date().toISOString(),
      editedBy: cu ? cu.fullName : 'غير محدد',
      reason: String(reason || 'تعديل بيانات الفاتورة').trim(),
      oldTotal,
      newTotal: totals.total,
      oldPaymentMethod: oldPay,
      newPaymentMethod: updates.paymentMethod || ord.paymentMethod,
      oldItemsCount,
      newItemsCount: newItems.reduce((s, x) => s + Number(x.qty), 0)
    });

    ord.items = newItems;
    ord.type = newType;
    ord.paymentMethod = updates.paymentMethod || ord.paymentMethod;
    ord.customerName = updates.customerName ?? ord.customerName;
    ord.customerPhone = updates.customerPhone ?? ord.customerPhone;
    ord.customerAddress = updates.customerAddress ?? ord.customerAddress;
    ord.note = updates.note ?? ord.note;
    Object.assign(ord, totals);

    save('order_edited', { orderId: ord.id, number: ord.number });
    return ord;
  }

  function refundOrder(orderId) {
    const ord = state.orders.find((o) => o.id === orderId);
    if (!ord) return null;
    ord.paymentStatus = 'refunded';
    ord.kitchenStatus = 'cancelled';
    if (ord.tableId) {
      const tbl = state.tables.find((t) => t.id === ord.tableId);
      if (tbl && tbl.activeOrderId === ord.id) { tbl.activeOrderId = null; tbl.status = 'available'; }
    }
    save('order_refunded', { orderId });
    return ord;
  }

  function resetDemo() {
    state = createSeedState();
    save('reset');
  }

  /* Clear ONLY live kitchen queue orders (new / preparing / ready) & free their tables */
  function clearKitchenOrders() {
    const activeIds = new Set(
      state.orders.filter((o) => ['new', 'preparing', 'ready'].includes(o.kitchenStatus)).map((o) => o.id)
    );
    const removedCount = activeIds.size;
    state.orders = state.orders.filter((o) => !activeIds.has(o.id));
    state.tables.forEach((t) => {
      if (t.activeOrderId && activeIds.has(t.activeOrderId)) {
        t.activeOrderId = null;
        t.status = 'available';
      }
    });
    save('kitchen_cleared', { removedCount });
    return removedCount;
  }

  /* Clean handover wipe: removes ALL orders, shifts, expenses & logs while KEEPING menu, settings, logo, tables & users */
  function wipeTransactionalData() {
    state.orders = [];
    state.shifts = [];
    state.expenses = [];
    state.stockLogs = [];
    state.tables.forEach((t) => {
      t.activeOrderId = null;
      t.reservation = null;
      t.status = 'available';
    });
    state.settings.nextOrderNumber = 1001;
    state.settings.nextShiftNumber = 1;
    save('data_wiped');
  }

  /* Optional Customer Accounts (completely separate from staff/admin users!) */
  const CUSTOMER_SESSION_KEY = 'pizzaya_crepe_customer_session_v1';

  function getCurrentCustomer() {
    try {
      const id = localStorage.getItem(CUSTOMER_SESSION_KEY);
      if (!id) return null;
      return (state.customers || []).find((c) => c.id === id) || null;
    } catch (e) { return null; }
  }

  function registerCustomer({ name, phone, address = '', password }) {
    const cleanPhone = String(phone || '').trim();
    const cleanName = String(name || '').trim();
    if (!cleanName || !cleanPhone) return { ok: false, error: 'أدخل الاسم ورقم الجوال' };
    if (!password || String(password).length < 4) return { ok: false, error: 'كلمة المرور يجب أن تكون 4 أحرف/أرقام على الأقل' };
    if (!Array.isArray(state.customers)) state.customers = [];
    if (state.customers.some((c) => c.phone === cleanPhone)) {
      return { ok: false, error: 'رقم الجوال مسجل بالفعل — يمكنك تسجيل الدخول' };
    }
    const cust = {
      id: uid('cust'),
      name: cleanName,
      phone: cleanPhone,
      address: String(address || '').trim(),
      passwordHash: hashPassword(password, 'pizzaya_cust_v1'),
      createdAt: new Date().toISOString()
    };
    state.customers.push(cust);
    try { localStorage.setItem(CUSTOMER_SESSION_KEY, cust.id); } catch (e) {}
    save('customer_registered');
    return { ok: true, customer: cust };
  }

  function loginCustomer(phone, password) {
    const cleanPhone = String(phone || '').trim();
    const cust = (state.customers || []).find((c) => c.phone === cleanPhone);
    if (!cust) return { ok: false, error: 'رقم الجوال غير مسجل' };
    if (cust.passwordHash !== hashPassword(password, 'pizzaya_cust_v1')) {
      return { ok: false, error: 'كلمة المرور غير صحيحة' };
    }
    try { localStorage.setItem(CUSTOMER_SESSION_KEY, cust.id); } catch (e) {}
    notify('customer_login', { customerId: cust.id }, false);
    return { ok: true, customer: cust };
  }

  function logoutCustomer() {
    try { localStorage.removeItem(CUSTOMER_SESSION_KEY); } catch (e) {}
    notify('customer_logout', null, false);
  }

  function getSessionUserId() {
    try { return sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || null; } catch (e) { return null; }
  }

  function getCurrentUser() {
    const id = getSessionUserId();
    if (!id) return null;
    return (state.users || []).find((u) => u.id === id && u.active) || null;
  }

  function login(username, password, remember = false) {
    const uname = String(username || '').trim().toLowerCase();
    const user = (state.users || []).find((u) => (u.username || '').toLowerCase() === uname);
    if (!user) return { ok: false, error: 'اسم المستخدم غير موجود' };
    if (!user.active) return { ok: false, error: 'هذا الحساب موقوف — تواصل مع المدير' };
    if (user.passwordHash !== hashPassword(password)) return { ok: false, error: 'كلمة المرور غير صحيحة' };
    try {
      sessionStorage.setItem(SESSION_KEY, user.id);
      if (remember) localStorage.setItem(SESSION_KEY, user.id);
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
    state.settings.activeRole = user.role;
    notify('auth_login', { userId: user.id }, false);
    return { ok: true, user };
  }

  function logout() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
    notify('auth_logout', null, false);
  }

  function hasPermission(perm) {
    const u = getCurrentUser();
    if (!u) return false;
    if (u.role === 'admin') return true;
    return Boolean(u.permissions && u.permissions[perm]);
  }

  function canAccessRoute(route) {
    const map = {
      dashboard: 'dashboard',
      pos: 'pos',
      tables: 'tables',
      kds: 'kds',
      shifts: () => hasPermission('shifts') || hasPermission('shiftsHistory'),
      menu: () => hasPermission('menuView') || hasPermission('menuAdd') || hasPermission('menuManage'),
      inventory: 'inventory',
      reports: 'reports',
      qr: 'qr',
      settings: 'settings'
    };
    const rule = map[route];
    if (!rule) return false;
    return typeof rule === 'function' ? rule() : hasPermission(rule);
  }

  function getDefaultRouteForUser(u = getCurrentUser()) {
    if (!u) return 'dashboard';
    if (u.role === 'admin') return 'dashboard';
    const order = ['dashboard', 'pos', 'tables', 'kds', 'shifts', 'menu', 'qr', 'inventory', 'reports', 'settings'];
    return order.find((r) => canAccessRoute(r)) || 'pos';
  }

  function importState(newState) {
    if (!newState || !newState.settings || !Array.isArray(newState.menuItems)) {
      throw new Error('Invalid backup file');
    }
    state = ensureUsersMigrated(newState);
    save('import');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayStr() { return todayISO(0); }

  window.Store = {
    get, save, subscribe, uid, fmtMoney, calcTotals,
    initStorage, getStorageStats,
    getActiveShift, calcShiftSummary, openShift, addShiftDrawerExpense, closeShift,
    createOrder, updateOrder, updateOrderKitchenStatus, settleOrder, refundOrder,
    clearKitchenOrders, wipeTransactionalData,
    getCurrentCustomer, registerCustomer, loginCustomer, logoutCustomer,
    resetDemo, importState, escapeHtml, todayStr,
    hashPassword, ROLE_PRESETS, PERMISSION_KEYS,
    getCurrentUser, login, logout, hasPermission, canAccessRoute, getDefaultRouteForUser
  };
})();
