/* ==========================================================================
   PRATIK PAYROLL - CORE APPLICATION SCRIPT (HYBRID ARCHITECTURE)
   ========================================================================== */

// --- Global Application State ---
let APP_MODE = 'OFFLINE'; // 'OFFLINE' or 'SERVER'
let SERVER_URL = ''; // Detected local server URL, e.g. http://localhost:3000
let LOCAL_DB = null; // In-memory database for Offline fallback mode
let currentCalendarEmployee = null;
let currentCalendarMonth = '2026-05';
let themeAccentColor = '#8b5cf6';

// Default Seed Generator (Mirrors server.js seed dataset)
function getSeedData() {
  const employees = [
    
  ];

  const attendance = [];
  const startDay = 1;
  const endDay = 26; // Seeding up to 26th
  const year = 2026;
  const month = 4; // May
  
  for (let d = startDay; d <= endDay; d++) {
    const dateStr = `2026-05-${d.toString().padStart(2, '0')}`;
    const dateObj = new Date(year, month, d);
    const dayOfWeek = dateObj.getDay();
    
    if (dayOfWeek === 4) continue; // Thursday Weekly Off
    
    employees.forEach(emp => {
      let inTime, outTime;
      let rand = Math.random();
      
      if (emp.id === "EMP001" && d === 12) {
        inTime = "09:45:10";
        outTime = "18:02:15";
      } else if (emp.id === "EMP003" && d === 18) {
        inTime = "08:52:30";
        outTime = "16:30:12";
      } else if (emp.id === "EMP005" && d === 15) {
        inTime = "09:00:00";
        outTime = "13:00:00";
      } else if (rand > 0.96) {
        return; // Absent
      } else {
        const offsetIn = Math.floor(Math.random() * 25) - 15;
        const inHour = 8;
        const inMin = 60 + offsetIn;
        
        const offsetOut = Math.floor(Math.random() * 20) - 5;
        const outHour = 18;
        const outMin = offsetOut;
        
        inTime = `${inHour.toString().padStart(2, '0')}:${(inMin % 60).toString().padStart(2, '0')}:00`;
        outTime = `${outHour.toString().padStart(2, '0')}:${(outMin % 60).toString().padStart(2, '0')}:00`;
      }
      
      const inParts = inTime.split(':').map(Number);
      const outParts = outTime.split(':').map(Number);
      const inMins = inParts[0] * 60 + inParts[1];
      const outMins = outParts[0] * 60 + outParts[1];
      const duration = (outMins - inMins) / 60;
      
      let lateMins = Math.max(0, inMins - 540); // 9:00 AM is 540 mins
      let earlyMins = Math.max(0, 1050 - outMins); // 5:30 PM is 1050 mins
      
      const grace = 15;
      const hourlyWage = emp.salary.type === "Hourly" ? emp.salary.hourlyRate : (emp.salary.basic / (26 * 8));
      let lateDeduction = 0;
      let earlyDeduction = 0;
      if (lateMins > grace) {
        lateDeduction = (lateMins / 60) * (hourlyWage * 0.5);
      }
      if (earlyMins > grace) {
        earlyDeduction = (earlyMins / 60) * (hourlyWage * 0.5);
      }
      const deductions = Math.round((lateDeduction + earlyDeduction) * 100) / 100;
      
      let overtime = 0;
      if (duration > 8.5) {
        overtime = Math.round((duration - 8) * 10) / 10;
      }
      
      attendance.push({
        empCode: emp.id,
        date: dateStr,
        punches: [inTime, outTime],
        in: inTime,
        out: outTime,
        status: duration < 5 ? "Half-Day" : (lateMins >= 15 ? "Late" : "Present"),
        duration: Math.round(duration * 100) / 100,
        overtime: overtime,
        deductions: Math.round(deductions * 100) / 100
      });
    });
  }

  const loans = [
    {
      id: "LOAN101",
      empCode: "EMP003",
      amount: 15000,
      emi: 2500,
      tenure: 6,
      repaid: 5000,
      reason: "Medical Emergency",
      date: "2026-03-10",
      payments: [
        { month: "2026-04", amount: 2500, date: "2026-04-30" },
        { month: "2026-05", amount: 2500, date: "2026-05-25" }
      ]
    }
  ];

  const settings = {
    company: {
      name: "Pratik Payroll & Compliance Solutions",
      address: "Suite 402, Quantum Towers, Malad West, Mumbai, MH - 400064",
      pan: "AAACP1234E",
      tan: "MUMP01234D",
      gst: "",
      registration: "PF/MH/BAN/0012345/000"
    },
    rules: {
      workStart: "09:00",
      workEnd: "17:30",
      gracePeriod: 15,
      latePenaltyMin: 30,
      earlyPenaltyMin: 30,
      weeklyOff: "Thursday"
    },
    themeColor: "#8b5cf6"
  };

  return { employees, attendance, loans, payrolls: [], settings };
}

// --- Dynamic Theme Swatch Customizer ---
function applyThemeAccent(color) {
  themeAccentColor = color;
  document.documentElement.style.setProperty('--primary-color', color);
  document.documentElement.style.setProperty('--primary-glow', `${color}40`); // Hex alpha opacity 25%
  
  // Highlight active swatch in UI
  document.querySelectorAll('#theme-swatch-picker .swatch').forEach(swatch => {
    if (swatch.dataset.color === color) {
      swatch.classList.add('active');
    } else {
      swatch.classList.remove('active');
    }
  });
}

// --- Hybrid Database Access API Layer ---
function initDatabase() {
  const localData = localStorage.getItem('pratik_payroll_db');
  if (!localData) {
    LOCAL_DB = getSeedData();
    localStorage.setItem('pratik_payroll_db', JSON.stringify(LOCAL_DB));
  } else {
    try {
      LOCAL_DB = JSON.parse(localData);
      
      // Perform direct migrations on existing LOCAL_DB schema
      let modified = false;
      LOCAL_DB.employees.forEach(emp => {
        if (!emp.salary.type) {
          emp.salary.type = "Fixed";
          emp.salary.hourlyRate = emp.salary.hourlyRate || Math.round((emp.salary.basic || 15000) / (26 * 8));
          modified = true;
        }
        // Force disable compliance for all
        if (!emp.compliance || emp.compliance.pf !== false || emp.compliance.esi !== false || emp.compliance.ptState !== "None") {
          emp.compliance = {
            pf: false,
            esi: false,
            ptState: "None"
          };
          modified = true;
        }
      });
      if (!LOCAL_DB.settings) {
        LOCAL_DB.settings = getSeedData().settings;
        modified = true;
      }
      if (!LOCAL_DB.settings.company) {
        LOCAL_DB.settings.company = getSeedData().settings.company;
        modified = true;
      }
      if (LOCAL_DB.settings.company.gst === undefined) {
        LOCAL_DB.settings.company.gst = "";
        modified = true;
      }
      if (LOCAL_DB.settings.rules && LOCAL_DB.settings.rules.workEnd !== "17:30") {
        LOCAL_DB.settings.rules.workEnd = "17:30";
        modified = true;
      }
      if (modified) saveLocalDB();
    } catch (e) {
      LOCAL_DB = getSeedData();
      localStorage.setItem('pratik_payroll_db', JSON.stringify(LOCAL_DB));
    }
  }
}

function saveLocalDB() {
  localStorage.setItem('pratik_payroll_db', JSON.stringify(LOCAL_DB));
}

// Helper to convert images to Base64 in frontend (uses Image+Canvas for reliability)
function loadImageAsBase64(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        resolve(dataUrl);
      } catch (e) {
        console.warn('Logo canvas conversion failed:', e);
        resolve(null);
      }
    };
    img.onerror = (e) => {
      console.warn('Logo image load failed:', e);
      resolve(null);
    };
    // Build absolute URL for reliability
    if (url.startsWith('http') || url.startsWith('data:')) {
      img.src = url;
    } else if (window.location.protocol === 'file:') {
      img.src = url; // relative path works for file://
    } else {
      img.src = `${window.location.origin}/${url.replace(/^\//, '')}`;
    }
  });
}

// Global API Dispatcher
async function apiGet(path) {
  if (APP_MODE === 'SERVER') {
    try {
      const res = await fetch(`${SERVER_URL}${path}`);
      if (res.ok) return await res.json();
      throw new Error(`API failed: ${res.statusText}`);
    } catch (e) {
      console.warn("Server disconnected, reverting to Sandbox mode", e);
      switchAppMode('OFFLINE');
      return mockApiGet(path);
    }
  } else {
    return mockApiGet(path);
  }
}

async function apiPost(path, payload, method = 'POST') {
  if (APP_MODE === 'SERVER') {
    try {
      const res = await fetch(`${SERVER_URL}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) return await res.json();
      throw new Error(`API failed: ${res.statusText}`);
    } catch (e) {
      console.warn("Server disconnected, reverting to Sandbox mode", e);
      switchAppMode('OFFLINE');
      return mockApiPost(path, payload, method);
    }
  } else {
    return mockApiPost(path, payload, method);
  }
}

// --- Offline database simulator (mock endpoints) ---
function mockApiGet(path) {
  initDatabase();
  
  if (path === '/api/db') return LOCAL_DB;
  if (path === '/api/employees') return LOCAL_DB.employees;
  if (path === '/api/attendance') return LOCAL_DB.attendance;
  if (path === '/api/loans') return LOCAL_DB.loans;
  if (path === '/api/payroll') return LOCAL_DB.payrolls || [];
  if (path === '/api/settings') return LOCAL_DB.settings;
  
  if (path.startsWith('/api/employees/')) {
    const id = path.split('/').pop();
    return LOCAL_DB.employees.find(e => e.id === id) || null;
  }
  return null;
}

function mockApiPost(path, payload, method) {
  initDatabase();
  
  if (path === '/api/db/restore') {
    LOCAL_DB = payload;
    saveLocalDB();
    return { success: true, message: "Database restored successfully!" };
  }

  // --- EMPLOYEES CRUD MOCK ---
  if (path === '/api/employees') {
    if (LOCAL_DB.employees.some(e => e.id === payload.id)) {
      return { error: "Employee Code already exists!" };
    }
    payload.avatar = payload.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
    LOCAL_DB.employees.push(payload);
    saveLocalDB();
    return payload;
  }

  if (path.startsWith('/api/employees/')) {
    const id = path.split('/').pop();
    const idx = LOCAL_DB.employees.findIndex(e => e.id === id);
    if (idx === -1) return { error: "Employee not found" };

    if (method === 'PUT') {
      LOCAL_DB.employees[idx] = { ...LOCAL_DB.employees[idx], ...payload };
      saveLocalDB();
      return LOCAL_DB.employees[idx];
    } else if (method === 'DELETE') {
      LOCAL_DB.employees.splice(idx, 1);
      LOCAL_DB.attendance = LOCAL_DB.attendance.filter(a => a.empCode !== id);
      LOCAL_DB.loans = LOCAL_DB.loans.filter(l => l.empCode !== id);
      saveLocalDB();
      return { success: true, message: "Employee profile deleted successfully" };
    }
  }

  // --- ATTENDANCE EDIT OVERRIDE MOCK ---
  if (path === '/api/attendance/edit') {
    const punch = payload;
    const emp = LOCAL_DB.employees.find(e => e.id === punch.empCode);
    if (!emp) return { error: "Employee code invalid." };

    let logIdx = LOCAL_DB.attendance.findIndex(a => a.empCode === punch.empCode && a.date === punch.date);
    if (punch.absent || !punch.in) {
      if (logIdx !== -1) {
        LOCAL_DB.attendance.splice(logIdx, 1);
      }
      saveLocalDB();
      return { empCode: punch.empCode, date: punch.date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
    }

    let log = LOCAL_DB.attendance.find(a => a.empCode === punch.empCode && a.date === punch.date);
    if (!log) {
      log = { empCode: punch.empCode, date: punch.date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
      LOCAL_DB.attendance.push(log);
    }

    const formatTime = t => {
      if (!t) return "";
      return t.split(':').length === 2 ? t + ':00' : t;
    };

    log.in = formatTime(punch.in);
    log.out = formatTime(punch.out);
    log.punches = [log.in];
    if (log.out) log.punches.push(log.out);

    const [inH, inM] = log.in.split(':').map(Number);
    let duration = 0;
    if (log.out) {
      const [outH, outM] = log.out.split(':').map(Number);
      duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
    }
    log.duration = Math.round(duration * 100) / 100;

    const [schH, schM] = LOCAL_DB.settings.rules.workStart.split(':').map(Number);
    const [endH, endM] = LOCAL_DB.settings.rules.workEnd.split(':').map(Number);
    const grace = LOCAL_DB.settings.rules.gracePeriod;
    const lateLimit = LOCAL_DB.settings.rules.latePenaltyMin;
    const earlyLimit = LOCAL_DB.settings.rules.earlyPenaltyMin;

    const schMins = schH * 60 + schM;
    const endMins = endH * 60 + endM;
    const actualInMins = inH * 60 + inM;

    let lateMins = Math.max(0, actualInMins - schMins);
    let earlyMins = 0;

    if (log.out) {
      const [outH, outM] = log.out.split(':').map(Number);
      earlyMins = Math.max(0, endMins - (outH * 60 + outM));
    }

    const hourlyWage = emp.salary.type === "Hourly" ? emp.salary.hourlyRate : (emp.salary.basic / (26 * 8));
    let lateDeduction = 0;
    let earlyDeduction = 0;
    if (lateMins > grace) {
      lateDeduction = (lateMins / 60) * (hourlyWage * 0.5);
    }
    if (log.out && earlyMins > grace) {
      earlyDeduction = (earlyMins / 60) * (hourlyWage * 0.5);
    }
    log.deductions = Math.round((lateDeduction + earlyDeduction) * 100) / 100;

    log.overtime = 0;
    if (duration > 8.5) {
      log.overtime = Math.round((duration - 8) * 10) / 10;
    }

    if (duration > 0 && duration < 5) {
      log.status = "Half-Day";
    } else if (duration >= 5) {
      log.status = lateMins > grace ? "Late" : "Present";
    } else {
      log.status = "Absent";
    }

    saveLocalDB();
    return log;
  }

  // --- ATTENDANCE OVERRIDES MOCK ---
  if (path === '/api/attendance') {
    const punch = payload;
    const emp = LOCAL_DB.employees.find(e => e.id === punch.empCode);
    if (!emp) return { error: "Employee code invalid." };

    let log = LOCAL_DB.attendance.find(a => a.empCode === punch.empCode && a.date === punch.date);
    if (!log) {
      log = { empCode: punch.empCode, date: punch.date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
      LOCAL_DB.attendance.push(log);
    }

    if (log.punches.length > 0) {
      const last = log.punches[log.punches.length - 1];
      const [lh, lm, ls] = last.split(':').map(Number);
      const [ch, cm, cs] = punch.time.split(':').map(Number);
      const lastSecs = lh * 3600 + lm * 60 + (ls || 0);
      const currSecs = ch * 3600 + cm * 60 + (cs || 0);
      if (Math.abs(currSecs - lastSecs) < 120) {
        return { success: false, message: "Consecutive double punches within 2 minutes ignored." };
      }
    }

    log.punches.push(punch.time);
    log.punches.sort();

    log.in = log.punches[0];
    log.out = log.punches.length > 1 ? log.punches[log.punches.length - 1] : "";

    const [inH, inM] = log.in.split(':').map(Number);
    let duration = 0;
    if (log.out) {
      const [outH, outM] = log.out.split(':').map(Number);
      duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
    }
    log.duration = Math.round(duration * 100) / 100;

    const [schH, schM] = LOCAL_DB.settings.rules.workStart.split(':').map(Number);
    const [endH, endM] = LOCAL_DB.settings.rules.workEnd.split(':').map(Number);
    const grace = LOCAL_DB.settings.rules.gracePeriod;
    const lateLimit = LOCAL_DB.settings.rules.latePenaltyMin;
    const earlyLimit = LOCAL_DB.settings.rules.earlyPenaltyMin;

    const schMins = schH * 60 + schM;
    const endMins = endH * 60 + endM;
    const actualInMins = inH * 60 + inM;

    let lateMins = Math.max(0, actualInMins - schMins);
    let earlyMins = 0;

    if (log.out) {
      const [outH, outM] = log.out.split(':').map(Number);
      earlyMins = Math.max(0, endMins - (outH * 60 + outM));
    }

    const hourlyWage = emp.salary.type === "Hourly" ? emp.salary.hourlyRate : (emp.salary.basic / (26 * 8));
    let lateDeduction = 0;
    let earlyDeduction = 0;
    if (lateMins > grace) {
      lateDeduction = (lateMins / 60) * (hourlyWage * 0.5);
    }
    if (log.out && earlyMins > grace) {
      earlyDeduction = (earlyMins / 60) * (hourlyWage * 0.5);
    }
    log.deductions = Math.round((lateDeduction + earlyDeduction) * 100) / 100;

    log.overtime = 0;
    if (duration > 8.5) {
      log.overtime = Math.round((duration - 8) * 10) / 10;
    }

    if (duration > 0 && duration < 5) {
      log.status = "Half-Day";
    } else if (duration >= 5) {
      log.status = lateMins > grace ? "Late" : "Present";
    } else {
      log.status = "Present";
    }

    saveLocalDB();
    return log;
  }

  // --- BULK FILE IMPORTS MOCK ---
  if (path === '/api/attendance/bulk') {
    let parsedCount = 0;
    let skippedCount = 0;
    const lines = payload.dataStr ? payload.dataStr.split(/\r?\n/) : [];
    
    if (payload.format === 'DAT') {
      const punchMap = {};
      lines.forEach(line => {
        const lineClean = line.replace(/\r/g, '').trim();
        if (!lineClean) return;

        // Split by tab or multiple whitespaces
        let cols = lineClean.split('\t');
        if (cols.length < 2) {
          cols = lineClean.split(/\s+/);
        }
        if (cols.length < 2) return;

        let empCodeRaw = cols[0].trim();

        // Smart Employee Code Matcher:
        // Try exact match first
        let matchedEmp = LOCAL_DB.employees.find(e => e.id.toLowerCase() === empCodeRaw.toLowerCase());

        // If not matched, and raw code is a number, try padding or matching numeric suffix
        if (!matchedEmp && /^\d+$/.test(empCodeRaw)) {
          const numVal = parseInt(empCodeRaw);
          
          // Try EMP00X style matching
          const padded = "EMP" + empCodeRaw.padStart(3, '0');
          matchedEmp = LOCAL_DB.employees.find(e => e.id.toLowerCase() === padded.toLowerCase());

          // Try matching suffix, e.g. "EMP001" ends with "1"
          if (!matchedEmp) {
            matchedEmp = LOCAL_DB.employees.find(e => {
              const match = e.id.match(/\d+$/);
              return match && parseInt(match[0]) === numVal;
            });
          }
        }

        if (!matchedEmp) {
          skippedCount++;
          return;
        }

        const empCode = matchedEmp.id; // standard alphanumeric ID

        // Extract and normalize Date:
        // Supports YYYY-MM-DD / YYYY/MM/DD and DD-MM-YYYY / DD/MM/YYYY
        let date = "";
        const ymdMatch = lineClean.match(/(\d{4})[-/](\d{2})[-/](\d{2})/);
        const dmyMatch = lineClean.match(/(\d{2})[-/](\d{2})[-/](\d{4})/);

        if (ymdMatch) {
          date = `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`;
        } else if (dmyMatch) {
          date = `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
        } else {
          skippedCount++;
          return;
        }

        // Extract and normalize Time:
        // Supports single digit hours and optional seconds
        let time = "";
        const timeMatch = lineClean.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);

        if (timeMatch) {
          const h = timeMatch[1].padStart(2, '0');
          const m = timeMatch[2].padStart(2, '0');
          const s = timeMatch[3] ? timeMatch[3].padStart(2, '0') : '00';
          time = `${h}:${m}:${s}`;
        } else {
          skippedCount++;
          return;
        }

        const key = `${empCode}_${date}`;
        if (!punchMap[key]) punchMap[key] = [];
        punchMap[key].push(time);
      });

      Object.keys(punchMap).forEach(key => {
        const [empCode, date] = key.split('_');
        let times = punchMap[key].sort();

        const filteredTimes = [];
        times.forEach(t => {
          if (filteredTimes.length === 0) {
            filteredTimes.push(t);
          } else {
            const last = filteredTimes[filteredTimes.length - 1];
            const [lh, lm, ls] = last.split(':').map(Number);
            const [ch, cm, cs] = t.split(':').map(Number);
            const lastSecs = lh * 3600 + lm * 60 + (ls || 0);
            const currSecs = ch * 3600 + cm * 60 + (cs || 0);
            if (Math.abs(currSecs - lastSecs) >= 120) {
              filteredTimes.push(t);
            }
          }
        });

        if (filteredTimes.length === 0) return;

        const earliest = filteredTimes[0];
        const latest = filteredTimes.length > 1 ? filteredTimes[filteredTimes.length - 1] : "";

        let log = LOCAL_DB.attendance.find(a => a.empCode === empCode && a.date === date);
        if (!log) {
          log = { empCode, date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
          LOCAL_DB.attendance.push(log);
        }

        log.punches = filteredTimes;
        log.in = earliest;
        log.out = latest;

        const emp = LOCAL_DB.employees.find(e => e.id === empCode);
        const [inH, inM] = earliest.split(':').map(Number);
        let duration = 0;
        if (latest) {
          const [outH, outM] = latest.split(':').map(Number);
          duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
        }
        log.duration = Math.round(duration * 100) / 100;

        const [schH, schM] = LOCAL_DB.settings.rules.workStart.split(':').map(Number);
        const [endH, endM] = LOCAL_DB.settings.rules.workEnd.split(':').map(Number);
        const grace = LOCAL_DB.settings.rules.gracePeriod;
        const lateLimit = LOCAL_DB.settings.rules.latePenaltyMin;
        const earlyLimit = LOCAL_DB.settings.rules.earlyPenaltyMin;

        const schMins = schH * 60 + schM;
        const endMins = endH * 60 + endM;
        const actualInMins = inH * 60 + inM;

        let lateMins = Math.max(0, actualInMins - schMins);
        let earlyMins = 0;

        if (latest) {
          const [outH, outM] = latest.split(':').map(Number);
          earlyMins = Math.max(0, endMins - (outH * 60 + outM));
        }

        const hourlyWage = emp.salary.type === "Hourly" ? emp.salary.hourlyRate : (emp.salary.basic / (26 * 8));
        let lateDeduction = 0;
        let earlyDeduction = 0;
        if (lateMins > grace) {
          lateDeduction = (lateMins / 60) * (hourlyWage * 0.5);
        }
        if (latest && earlyMins > grace) {
          earlyDeduction = (earlyMins / 60) * (hourlyWage * 0.5);
        }
        log.deductions = Math.round((lateDeduction + earlyDeduction) * 100) / 100;

        log.overtime = 0;
        if (duration > 8.5) {
          log.overtime = Math.round((duration - 8) * 10) / 10;
        }

        if (duration > 0 && duration < 5) {
          log.status = "Half-Day";
        } else if (duration >= 5) {
          log.status = lateMins > grace ? "Late" : "Present";
        } else {
          log.status = "Present";
        }

        parsedCount++;
      });
    } else if (payload.format === 'CSV') {
      lines.forEach((line, idx) => {
        if (idx === 0 && line.toLowerCase().includes('code')) return;
        if (!line.trim()) return;

        const cols = line.split(',');
        if (cols.length < 3) return;

        const empCode = cols[0].trim();
        const date = cols[1].trim();
        const inTime = cols[2].trim();
        const outTime = cols.length > 3 ? cols[3].trim() : "";

        if (!LOCAL_DB.employees.some(e => e.id === empCode)) {
          skippedCount++;
          return;
        }

        let log = LOCAL_DB.attendance.find(a => a.empCode === empCode && a.date === date);
        if (!log) {
          log = { empCode, date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
          LOCAL_DB.attendance.push(log);
        }

        log.punches = [inTime];
        if (outTime) log.punches.push(outTime);
        log.in = inTime;
        log.out = outTime;

        const emp = LOCAL_DB.employees.find(e => e.id === empCode);
        const [inH, inM] = inTime.split(':').map(Number);
        let duration = 0;
        if (outTime) {
          const [outH, outM] = outTime.split(':').map(Number);
          duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
        }
        log.duration = Math.round(duration * 100) / 100;

        const [schH, schM] = LOCAL_DB.settings.rules.workStart.split(':').map(Number);
        const [endH, endM] = LOCAL_DB.settings.rules.workEnd.split(':').map(Number);
        const grace = LOCAL_DB.settings.rules.gracePeriod;
        const lateLimit = LOCAL_DB.settings.rules.latePenaltyMin;
        const earlyLimit = LOCAL_DB.settings.rules.earlyPenaltyMin;

        const schMins = schH * 60 + schM;
        const endMins = endH * 60 + endM;
        const actualInMins = inH * 60 + inM;

        let lateMins = Math.max(0, actualInMins - schMins);
        let earlyMins = 0;

        if (outTime) {
          const [outH, outM] = outTime.split(':').map(Number);
          earlyMins = Math.max(0, endMins - (outH * 60 + outM));
        }

        const hourlyWage = emp.salary.type === "Hourly" ? emp.salary.hourlyRate : (emp.salary.basic / (26 * 8));
        let lateDeduction = 0;
        let earlyDeduction = 0;
        if (lateMins > grace) {
          lateDeduction = (lateMins / 60) * (hourlyWage * 0.5);
        }
        if (outTime && earlyMins > grace) {
          earlyDeduction = (earlyMins / 60) * (hourlyWage * 0.5);
        }
        log.deductions = Math.round((lateDeduction + earlyDeduction) * 100) / 100;

        log.overtime = 0;
        if (duration > 8.5) {
          log.overtime = Math.round((duration - 8) * 10) / 10;
        }

        if (duration > 0 && duration < 5) {
          log.status = "Half-Day";
        } else if (duration >= 5) {
          log.status = lateMins > grace ? "Late" : "Present";
        } else {
          log.status = "Present";
        }

        parsedCount++;
      });
    } else if (payload.format === 'EXCEL') {
      let year = new Date().getFullYear();
      let month = new Date().getMonth() + 1;
      let processedKeys = new Set();

      // Find date range
      for (let i = 0; i < payload.rows.length; i++) {
        const row = payload.rows[i];
        if (!row || row.length === 0) continue;
        const firstCell = String(row[0] || '').trim();
        if (firstCell.includes('Date:')) {
          const dateMatch = firstCell.match(/Date:\s*(\d{4})[-/](\d{1,2})/);
          if (dateMatch) {
            year = parseInt(dateMatch[1]);
            month = parseInt(dateMatch[2]);
          }
          break;
        }
      }

      let currentEmp = null;
      let dayHeaders = null;

      for (let i = 0; i < payload.rows.length; i++) {
        const row = payload.rows[i];
        if (!row || row.length === 0) continue;

        const firstCell = String(row[0] || '').trim();

        if (firstCell.includes('ID:') && firstCell.includes('Name:')) {
          const idMatch = firstCell.match(/ID:\s*([A-Za-z0-9]+)/i);
          const nameMatch = firstCell.match(/Name:\s*([^\t,:]+?)(?:\s+Dept:|\s+Dept\.:|\s+Shift:|$)/i);
          if (idMatch) {
            const rawId = idMatch[1].trim();
            let matchedEmp = LOCAL_DB.employees.find(e => e.id.toLowerCase() === rawId.toLowerCase());
            if (!matchedEmp && /^\d+$/.test(rawId)) {
              const numVal = parseInt(rawId);
              const padded = "EMP" + rawId.padStart(3, '0');
              matchedEmp = LOCAL_DB.employees.find(e => e.id.toLowerCase() === padded.toLowerCase());
              if (!matchedEmp) {
                matchedEmp = LOCAL_DB.employees.find(e => {
                  const match = e.id.match(/\d+$/);
                  return match && parseInt(match[0]) === numVal;
                });
              }
            }
            currentEmp = matchedEmp || { id: rawId, name: nameMatch ? nameMatch[1].trim() : rawId };
          }
          dayHeaders = null;
          continue;
        }

        if (currentEmp && !dayHeaders) {
          const hasOne = row.some(cell => parseInt(cell) === 1);
          const hasTwo = row.some(cell => parseInt(cell) === 2);
          if (hasOne && hasTwo) {
            dayHeaders = row.map(cell => {
              const val = parseInt(cell);
              return (!isNaN(val) && val >= 1 && val <= 31) ? val : null;
            });
            continue;
          }
        }

        if (currentEmp && dayHeaders) {
          for (let colIdx = 0; colIdx < row.length; colIdx++) {
            const dayNum = dayHeaders[colIdx];
            if (!dayNum) continue;

            const cellVal = String(row[colIdx] || '').trim();
            if (!cellVal) continue;

            // Extract ALL time patterns (HH:MM or H:MM) from cell text
            const timeMatches = cellVal.match(/(\d{1,2}:\d{2})/g);
            const punches = timeMatches ? timeMatches.map(t => t.trim()) : [];

            if (punches.length === 0) continue;

            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const empCode = currentEmp.id;

            if (!LOCAL_DB.employees.some(e => e.id === empCode)) {
              skippedCount++;
              continue;
            }

            const key = `${empCode}_${dateStr}`;
            let log = LOCAL_DB.attendance.find(a => a.empCode === empCode && a.date === dateStr);
            if (!log) {
              log = { empCode, date: dateStr, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
              LOCAL_DB.attendance.push(log);
            }

            if (!processedKeys.has(key)) {
              log.punches = [];
              processedKeys.add(key);
            }

            punches.forEach(p => {
              if (!log.punches.includes(p)) {
                log.punches.push(p);
              }
            });

            log.punches.sort();
            log.in = log.punches[0];
            log.out = log.punches.length > 1 ? log.punches[log.punches.length - 1] : "";

            const empObj = LOCAL_DB.employees.find(e => e.id === empCode);
            const [inH, inM] = log.in.split(':').map(Number);
            let duration = 0;
            if (log.out) {
              const [outH, outM] = log.out.split(':').map(Number);
              duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
            }
            log.duration = Math.round(duration * 100) / 100;

            const [schH, schM] = LOCAL_DB.settings.rules.workStart.split(':').map(Number);
            const [endH, endM] = LOCAL_DB.settings.rules.workEnd.split(':').map(Number);
            const grace = LOCAL_DB.settings.rules.gracePeriod;
            const lateLimit = LOCAL_DB.settings.rules.latePenaltyMin;
            const earlyLimit = LOCAL_DB.settings.rules.earlyPenaltyMin;

            const schMins = schH * 60 + schM;
            const endMins = endH * 60 + endM;
            const actualInMins = inH * 60 + inM;

            let lateMins = Math.max(0, actualInMins - schMins);
            let earlyMins = 0;

            if (log.out) {
              const [outH, outM] = log.out.split(':').map(Number);
              earlyMins = Math.max(0, endMins - (outH * 60 + outM));
            }

            const hourlyWage = empObj.salary.type === "Hourly" ? empObj.salary.hourlyRate : (empObj.salary.basic / (26 * 8));
            let lateDeduction = 0;
            let earlyDeduction = 0;
            if (lateMins > grace) {
              lateDeduction = (lateMins / 60) * (hourlyWage * 0.5);
            }
            if (log.out && earlyMins > grace) {
              earlyDeduction = (earlyMins / 60) * (hourlyWage * 0.5);
            }
            log.deductions = Math.round((lateDeduction + earlyDeduction) * 100) / 100;

            log.overtime = 0;
            if (duration > 8.5) {
              log.overtime = Math.round((duration - 8) * 10) / 10;
            }

            if (duration > 0 && duration < 5) {
              log.status = "Half-Day";
            } else if (duration >= 5) {
              log.status = lateMins > grace ? "Late" : "Present";
            } else {
              log.status = "Present";
            }

            parsedCount++;
          }
        }
      }
    }

    saveLocalDB();
    return { success: true, parsedCount, skippedCount };
  }

  // --- LOANS MOCK ---
  if (path === '/api/loans') {
    payload.id = "LOAN" + Math.floor(100 + Math.random() * 900);
    payload.repaid = 0;
    payload.payments = [];
    LOCAL_DB.loans.push(payload);
    saveLocalDB();
    return payload;
  }

  if (path.startsWith('/api/loans/')) {
    const loanId = path.split('/').pop();
    const loanIdx = LOCAL_DB.loans.findIndex(l => l.id === loanId);
    if (loanIdx === -1) return { error: "Loan not found" };

    if (method === 'PUT') {
      LOCAL_DB.loans[loanIdx] = {
        ...LOCAL_DB.loans[loanIdx],
        ...payload,
        amount: parseInt(payload.amount),
        emi: parseInt(payload.emi) || 0,
        tenure: parseInt(payload.tenure) || 0
      };
      saveLocalDB();
      return LOCAL_DB.loans[loanIdx];
    } else if (method === 'DELETE') {
      LOCAL_DB.loans.splice(loanIdx, 1);
      saveLocalDB();
      return { success: true, message: "Advance loan deleted successfully" };
    }
  }

  // --- PAYROLL CALCULATION MOCK ---
  if (path === '/api/payroll/calculate') {
    const targetMonth = payload.month;
    const results = [];

    LOCAL_DB.employees.forEach(emp => {
      const empLogs = LOCAL_DB.attendance.filter(a => a.empCode === emp.id && a.date.startsWith(targetMonth));
      let presentDays = 0;
      let absentDays = 0;
      let halfDays = 0;
      let lateDeductions = 0;
      let totalOTHours = 0;
      let totalWorkedHours = 0;

      empLogs.forEach(log => {
        if (log.status === "Present" || log.status === "Late") {
          presentDays++;
        } else if (log.status === "Half-Day") {
          halfDays += 0.5;
        } else if (log.status === "Absent") {
          absentDays++;
        }
        lateDeductions += (log.deductions || 0);
        totalOTHours += (log.overtime || 0);
        totalWorkedHours += (log.duration || 0);
      });

      const totalDaysWorked = presentDays + halfDays;

      let basic = 0;
      let hra = 0;
      let allowances = emp.salary.allowances || 0;
      let otPay = 0;
      let hourlyWage = 0;

      if (emp.salary.type === "Hourly") {
        const regularHours = Math.max(0, totalWorkedHours - totalOTHours);
        basic = Math.round(regularHours * emp.salary.hourlyRate * 100) / 100;
        hra = 0;
        otPay = totalOTHours * emp.salary.hourlyRate * 1.5;
        hourlyWage = emp.salary.hourlyRate;
      } else {
        basic = emp.salary.basic;
        hra = emp.salary.hra;
        otPay = totalOTHours * emp.salary.otRate * 1.5;
        hourlyWage = emp.salary.basic / (26 * 8);
      }

      // 26-day attendance bonus rule (full Present days only, not Half-Days)
      let attendanceBonus = 0;
      if (presentDays >= 26) {
        attendanceBonus = 2000;
      }
      const grossEarnings = basic + hra + allowances + otPay + attendanceBonus;

      let pfEmployee = 0;
      let pfEmployer = 0;
      if (emp.compliance.pf) {
        const pfBasis = Math.min(basic, 15000);
        pfEmployee = Math.round(pfBasis * 0.12 * 100) / 100;
        pfEmployer = Math.round(pfBasis * 0.1361 * 100) / 100;
      }

      let esiEmployee = 0;
      let esiEmployer = 0;
      if (emp.compliance.esi && grossEarnings <= 21000) {
        esiEmployee = Math.round(grossEarnings * 0.0075 * 100) / 100;
        esiEmployer = Math.round(grossEarnings * 0.0325 * 100) / 100;
      }

      let pt = 0;
      const ptState = emp.compliance.ptState;
      if (ptState === "MH") {
        pt = grossEarnings <= 7500 ? 0 : (grossEarnings <= 10000 ? 175 : 200);
        if (targetMonth.endsWith("-02") && pt === 200) pt = 250;
      } else if (ptState === "KA") {
        pt = grossEarnings <= 25000 ? 0 : 200;
      } else if (["WB", "TN", "AP", "GJ"].includes(ptState)) {
        pt = grossEarnings <= 10000 ? 0 : (grossEarnings <= 15000 ? 150 : 200);
      }

      let emiDeduction = 0;
      const activeLoan = LOCAL_DB.loans.find(l => l.empCode === emp.id && (l.amount - l.repaid) > 0);
      if (activeLoan) {
        const remaining = activeLoan.amount - activeLoan.repaid;
        emiDeduction = Math.min(activeLoan.emi, remaining);
      }

      const totalDeductions = pfEmployee + esiEmployee + pt + lateDeductions + emiDeduction;
      const netSalary = Math.round((grossEarnings - totalDeductions) * 100) / 100;

      results.push({
        empId: emp.id,
        name: emp.name,
        designation: emp.designation,
        department: emp.department,
        salaryType: emp.salary.type || "Fixed",
        hourlyRate: emp.salary.hourlyRate || 0,
        totalHours: Math.round(totalWorkedHours * 100) / 100,
        basic: Math.round(basic * 100) / 100,
        hra: Math.round(hra * 100) / 100,
        allowances: Math.round(allowances * 100) / 100,
        attendanceBonus: attendanceBonus,
        otHours: totalOTHours,
        otPay: Math.round(otPay * 100) / 100,
        gross: Math.round(grossEarnings * 100) / 100,
        pfEmp: pfEmployee,
        pfEmpr: pfEmployer,
        esiEmp: esiEmployee,
        esiEmpr: esiEmployer,
        pt,
        latePenalty: Math.round(lateDeductions * 100) / 100,
        advanceEmi: emiDeduction,
        totalDeductions: Math.round(totalDeductions * 100) / 100,
        net: netSalary,
        daysWorked: totalDaysWorked,
        presentDays: presentDays,
        loanId: activeLoan ? activeLoan.id : null
      });
    });

    return { month: targetMonth, records: results };
  }

  if (path === '/api/payroll/lock') {
    LOCAL_DB.payrolls = (LOCAL_DB.payrolls || []).filter(p => p.month !== payload.month);
    LOCAL_DB.payrolls.push(payload);

    payload.records.forEach(rec => {
      if (rec.loanId && rec.advanceEmi > 0) {
        const loan = LOCAL_DB.loans.find(l => l.id === rec.loanId);
        if (loan) {
          const exists = loan.payments.some(p => p.month === payload.month);
          if (!exists) {
            loan.repaid += rec.advanceEmi;
            loan.payments.push({
              month: payload.month,
              amount: rec.advanceEmi,
              date: new Date().toISOString().split('T')[0]
            });
          }
        }
      }
    });

    saveLocalDB();
    return { success: true, message: `Payroll locked successfully!` };
  }

  // --- SETTINGS MOCK ---
  if (path === '/api/settings') {
    LOCAL_DB.settings = { ...LOCAL_DB.settings, ...payload };
    saveLocalDB();
    return LOCAL_DB.settings;
  }

  return null;
}

// --- App Mode Toggle Switcher ---
function switchAppMode(mode) {
  APP_MODE = mode;
  const badge = document.getElementById('connection-badge');
  const dot = badge.querySelector('.badge-dot');
  const text = badge.querySelector('.badge-text');

  if (mode === 'SERVER') {
    badge.className = 'connection-badge online';
    text.textContent = 'Server Connected';
  } else {
    badge.className = 'connection-badge offline';
    text.textContent = 'Offline Sandbox';
  }
}

// Autodetect Local Node.js API Server
async function autodetectServer() {
  const host = window.location.host;
  const tryUrl = `http://${host || 'localhost:3000'}`;
  try {
    const res = await fetch(`${tryUrl}/api/settings`);
    if (res.ok) {
      SERVER_URL = tryUrl;
      switchAppMode('SERVER');
      console.log(`Node Server detected at ${SERVER_URL}`);
      return;
    }
  } catch (e) {
    try {
      const res = await fetch('http://localhost:3000/api/settings');
      if (res.ok) {
        SERVER_URL = 'http://localhost:3000';
        switchAppMode('SERVER');
        console.log("Local Node Server detected on Port 3000");
        return;
      }
    } catch (err) {}
  }
  
  switchAppMode('OFFLINE');
  console.log("Direct File Access detected. Starting offline localStorage Sandbox database.");
  initDatabase();
}

// --- Dynamic Core Controllers & UI Renderers ---

// Update Live clock UI
function startClock() {
  const timeEl = document.getElementById('live-time');
  const dateEl = document.getElementById('live-date');
  
  setInterval(() => {
    const now = new Date();
    let hh = now.getHours();
    let mm = now.getMinutes().toString().padStart(2, '0');
    let ss = now.getSeconds().toString().padStart(2, '0');
    let ampm = hh >= 12 ? 'PM' : 'AM';
    hh = hh % 12 || 12;
    hh = hh.toString().padStart(2, '0');
    timeEl.textContent = `${hh}:${mm}:${ss} ${ampm}`;
    
    const options = { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' };
    dateEl.textContent = now.toLocaleDateString('en-IN', options);
  }, 1000);
}

// Toast notification helper
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.style.position = 'fixed';
  toast.style.bottom = '24px';
  toast.style.right = '24px';
  toast.style.padding = '12px 24px';
  toast.style.borderRadius = '8px';
  toast.style.zIndex = '999';
  toast.style.fontSize = '13px';
  toast.style.fontWeight = '600';
  toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5)';
  toast.style.border = '1px solid rgba(255, 255, 255, 0.08)';
  toast.style.transition = 'all 0.3s ease';
  
  if (type === 'success') {
    toast.style.backgroundColor = 'var(--emerald-glow)';
    toast.style.color = 'var(--emerald)';
  } else if (type === 'error') {
    toast.style.backgroundColor = 'var(--rose-glow)';
    toast.style.color = 'var(--rose)';
  } else {
    toast.style.backgroundColor = 'var(--cyan-glow)';
    toast.style.color = 'var(--cyan)';
  }

  toast.textContent = message;
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// 1. DASHBOARD CONTROLLER
async function loadDashboard() {
  const employees = await apiGet('/api/employees');
  const attendance = await apiGet('/api/attendance');
  const loans = await apiGet('/api/loans');
  const settings = await apiGet('/api/settings');

  document.getElementById('stat-total-emp').textContent = employees.length;

  const todayStr = new Date().toISOString().split('T')[0];
  const todayLogs = attendance.filter(a => a.date === todayStr);
  const clockedIn = todayLogs.filter(a => a.in && !a.out).length;
  const fullyPresent = todayLogs.filter(a => a.in && a.out).length;
  document.getElementById('stat-active-punches').textContent = `${clockedIn + fullyPresent} / ${employees.length}`;

  let totalPending = 0;
  loans.forEach(l => {
    const bal = l.amount - l.repaid;
    if (bal > 0) totalPending += bal;
  });
  document.getElementById('stat-pending-loans').textContent = `₹${totalPending.toLocaleString('en-IN')}`;

  let payrollEstimate = 0;
  employees.forEach(e => {
    if (e.salary.type === 'Hourly') {
      // For Hourly, estimate based on 160 hours monthly (20 days * 8 hrs)
      payrollEstimate += (160 * e.salary.hourlyRate + e.salary.allowances);
    } else {
      payrollEstimate += (e.salary.basic + e.salary.hra + e.salary.allowances);
    }
  });
  document.getElementById('stat-payroll-cost').textContent = `₹${payrollEstimate.toLocaleString('en-IN')}`;

  let totalIssued = 0;
  let totalPaid = 0;
  loans.forEach(l => {
    totalIssued += l.amount;
    totalPaid += l.repaid;
  });
  const loanPct = totalIssued > 0 ? Math.round((totalPaid / totalIssued) * 100) : 0;
  document.getElementById('loan-progress-percentage').textContent = `${loanPct}%`;
  document.getElementById('loan-progress-bar').style.width = `${loanPct}%`;
  document.getElementById('loan-repaid-val').textContent = `₹${totalPaid.toLocaleString('en-IN')} Paid`;
  document.getElementById('loan-total-val').textContent = `₹${totalIssued.toLocaleString('en-IN')} Total`;

  document.getElementById('snap-shift').textContent = `${settings.rules.workStart} - ${settings.rules.workEnd}`;
  document.getElementById('snap-grace').textContent = `${settings.rules.gracePeriod} Mins`;

  const feedContainer = document.getElementById('today-attendance-feed');
  feedContainer.innerHTML = '';

  const activePunches = attendance.filter(a => a.date === todayStr || a.date === '2026-05-26');
  
  if (activePunches.length === 0) {
    feedContainer.innerHTML = `
      <div class="empty-state py-4 text-center">
        <i data-lucide="alert-circle" class="text-muted"></i>
        <p class="mt-2 text-muted">No punches clocked today yet.</p>
      </div>`;
    lucide.createIcons();
    return;
  }

  activePunches.forEach(log => {
    const emp = employees.find(e => e.id === log.empCode);
    if (!emp) return;

    const row = document.createElement('div');
    row.className = 'today-feed-row';
    row.innerHTML = `
      <div class="feed-emp-details">
        <div class="feed-avatar">${emp.avatar}</div>
        <div class="feed-info">
          <span class="feed-name">${emp.name}</span>
          <span class="feed-code">${emp.id} • ${emp.designation}</span>
        </div>
      </div>
      <div class="feed-punches">
        <span class="feed-time-text text-indigo">IN: ${log.in || '--'} • OUT: ${log.out || '--'}</span>
        <span class="feed-duration">${log.duration ? log.duration + ' Hrs worked' : 'Active Duty'}</span>
      </div>`;
    feedContainer.appendChild(row);
  });
  
  lucide.createIcons();
}

// 2. EMPLOYEES DIRECTORY CONTROLLER
async function loadEmployees() {
  const employees = await apiGet('/api/employees');
  const searchVal = document.getElementById('search-emp').value.toLowerCase();
  const filterDept = document.getElementById('filter-dept').value;

  const tableBody = document.getElementById('employees-table-body');
  tableBody.innerHTML = '';

  const filtered = employees.filter(emp => {
    const matchesSearch = emp.name.toLowerCase().includes(searchVal) || 
                          emp.id.toLowerCase().includes(searchVal) ||
                          emp.designation.toLowerCase().includes(searchVal);
    const matchesDept = !filterDept || emp.department === filterDept;
    return matchesSearch && matchesDept;
  });

  if (filtered.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted">No employees registered.</td></tr>`;
    return;
  }

  filtered.forEach(emp => {
    const tr = document.createElement('tr');
    
    // Display different descriptions for hourly rates vs fixed
    let rateText = '';
    if (emp.salary.type === 'Hourly') {
      rateText = `<span class="badge badge-cyan">₹${emp.salary.hourlyRate}/Hr</span>`;
    } else {
      rateText = `₹${emp.salary.basic.toLocaleString('en-IN')}`;
    }

    tr.innerHTML = `
      <td><span class="badge badge-indigo">${emp.id}</span></td>
      <td>
        <div class="emp-cell">
          <div class="user-avatar">${emp.avatar}</div>
          <div class="emp-info">
            <span class="emp-name-txt">${emp.name}</span>
            <span class="emp-code-txt">${emp.contact}</span>
          </div>
        </div>
      </td>
      <td>
        <div class="emp-info">
          <span class="font-semibold">${emp.designation}</span>
          <span class="text-muted small-text">${emp.department}</span>
        </div>
      </td>
      <td>${rateText}</td>
      <td>
        <div class="flex flex-row" style="gap:4px;">
          <span class="badge ${emp.compliance.pf ? 'badge-emerald' : 'badge-rose'}">PF</span>
          <span class="badge ${emp.compliance.esi ? 'badge-emerald' : 'badge-rose'}">ESI</span>
          <span class="badge badge-cyan">${emp.compliance.ptState}</span>
        </div>
      </td>
      <td>
        <div class="emp-info">
          <span class="font-semibold">${emp.bank.name}</span>
          <span class="text-muted small-text">${emp.bank.account}</span>
        </div>
      </td>
      <td class="text-right">
        <div class="action-btns-cell">
          <button class="action-icon-btn btn-edit" data-id="${emp.id}" title="Edit Profile"><i data-lucide="edit-3"></i></button>
          <button class="action-icon-btn btn-delete" data-id="${emp.id}" title="Delete Profile"><i data-lucide="trash-2"></i></button>
        </div>
      </td>`;
    tableBody.appendChild(tr);
  });

  document.querySelectorAll('.btn-edit').forEach(btn => {
    btn.addEventListener('click', () => openEmployeeForm('EDIT', btn.dataset.id));
  });

  document.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteEmployee(btn.dataset.id));
  });

  lucide.createIcons();
}

async function deleteEmployee(id) {
  if (confirm(`Are you absolutely sure you want to delete Employee ${id}? This deletes all their attendance logs and loans permanently.`)) {
    const res = await apiPost(`/api/employees/${id}`, {}, 'DELETE');
    if (res.success) {
      showToast(res.message);
      loadEmployees();
    } else {
      showToast(res.error, 'error');
    }
  }
}

// 3. ATTENDANCE CONTROLLER & CALENDAR
async function loadAttendancePortal() {
  const employees = await apiGet('/api/employees');
  const attendance = await apiGet('/api/attendance');
  const todayStr = new Date().toISOString().split('T')[0];

  const cardsContainer = document.getElementById('attendance-status-cards');
  cardsContainer.innerHTML = '';

  if (employees.length === 0) {
    cardsContainer.innerHTML = `<div class="card glass text-center py-4 text-muted w-full" style="grid-column: 1/-1;">Please register employees to configure attendance logs.</div>`;
    return;
  }

  employees.forEach(emp => {
    const log = attendance.find(a => a.empCode === emp.id && (a.date === todayStr || a.date === '2026-05-26'));
    
    let statusLabel = 'Absent';
    let statusClass = 'badge-rose';
    let firstIn = '--';
    let lastOut = '--';
    let workedHrs = '--';

    if (log) {
      statusLabel = log.status;
      firstIn = log.in || '--';
      lastOut = log.out || '--';
      workedHrs = log.duration ? `${log.duration} Hrs` : 'Active';
      
      if (log.status === 'Present') statusClass = 'badge-emerald';
      else if (log.status === 'Late') statusClass = 'badge-amber';
      else if (log.status === 'Half-Day') statusClass = 'badge-cyan';
    }

    const card = document.createElement('div');
    card.className = 'card glass att-card';
    card.innerHTML = `
      <div class="att-card-header">
        <div class="att-profile">
          <div class="att-avatar">${emp.avatar}</div>
          <div class="emp-info">
            <span class="font-bold">${emp.name}</span>
            <span class="text-muted small-text">${emp.id} • ${emp.designation}</span>
          </div>
        </div>
        <span class="badge ${statusClass}">${statusLabel}</span>
      </div>
      <div class="att-card-body">
        <div class="att-log-row">
          <span class="att-log-label">First Punch IN:</span>
          <span class="att-log-value ${firstIn === '--' ? 'null' : ''}">${firstIn}</span>
        </div>
        <div class="att-log-row">
          <span class="att-log-label">Last Punch OUT:</span>
          <span class="att-log-value ${lastOut === '--' ? 'null' : ''}">${lastOut}</span>
        </div>
        <div class="att-log-row">
          <span class="att-log-label">Duration Worked:</span>
          <span class="att-log-value text-indigo">${workedHrs}</span>
        </div>
      </div>`;
      
    card.addEventListener('click', () => openMonthlyCalendarModal(emp));
    cardsContainer.appendChild(card);
  });
}

// Add month navigation event listeners
document.getElementById('cal-prev')?.addEventListener('click', () => changeMonth(-1));
document.getElementById('cal-next')?.addEventListener('click', () => changeMonth(1));

function changeMonth(delta) {
  const [yearStr, monthStr] = currentCalendarMonth.split('-');
  let year = parseInt(yearStr);
  let month = parseInt(monthStr) - 1; // 0-indexed
  const date = new Date(year, month + delta);
  year = date.getFullYear();
  month = date.getMonth();
  const newMonthStr = (month + 1).toString().padStart(2, '0');
  currentCalendarMonth = `${year}-${newMonthStr}`;
  
  const picker = document.getElementById('cal-month-picker');
  if (picker) picker.value = currentCalendarMonth;
  
  document.getElementById('cal-current-month').textContent = date.toLocaleString('default', { month: 'long', year: 'numeric' });
  renderCalendarGrid();
}

// 4. MONTHLY GRID CALENDAR COMPILER
async function openMonthlyCalendarModal(employee) {
  currentCalendarEmployee = employee;
  document.getElementById('cal-emp-name').textContent = employee.name;
  document.getElementById('cal-emp-meta').textContent = `${employee.id} • ${employee.department} (${employee.designation})`;
  
  // Default to current month instead of hardcoded May 2026
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = (now.getMonth() + 1).toString().padStart(2, '0');
  currentCalendarMonth = `${curYear}-${curMonth}`;
  
  const picker = document.getElementById('cal-month-picker');
  if (picker) picker.value = currentCalendarMonth;
  
  document.getElementById('cal-current-month').textContent = now.toLocaleString('default', { month: 'long', year: 'numeric' });
  
  await renderCalendarGrid();
  document.getElementById('modal-calendar').classList.add('active');
}

// Update renderCalendarGrid to support edit on cell click
async function renderCalendarGrid() {
  const grid = document.getElementById('calendar-days-grid');
  grid.innerHTML = '';

  const attendance = await apiGet('/api/attendance');
  
  const [yearStr, monthStr] = currentCalendarMonth.split('-');
  const year = parseInt(yearStr);
  const monthIdx = parseInt(monthStr) - 1;

  const firstDay = new Date(year, monthIdx, 1).getDay();
  const totalDays = new Date(year, monthIdx + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'calendar-day-cell empty';
    grid.appendChild(empty);
  }

  for (let d = 1; d <= totalDays; d++) {
    const dayStr = `${yearStr}-${monthStr}-${d.toString().padStart(2, '0')}`;
    const dateObj = new Date(year, monthIdx, d);
    const dayOfWeek = dateObj.getDay();

    const cell = document.createElement('div');
    cell.className = 'calendar-day-cell';
    
    const numSpan = document.createElement('span');
    numSpan.className = 'day-number';
    numSpan.textContent = d;
    cell.appendChild(numSpan);

    const log = attendance.find(a => a.empCode === currentCalendarEmployee.id && a.date === dayStr);
    const dot = document.createElement('span');
    dot.className = 'day-cell-dot';
    
    const tooltip = document.createElement('div');
    tooltip.className = 'tooltip-box';
    
    if (log) {
      if (log.status === 'Present') {
        cell.classList.add('present');
        tooltip.innerHTML = `<strong>Present</strong><br>IN: ${log.in}<br>OUT: ${log.out}<br>Worked: ${log.duration} hrs`;
      } else if (log.status === 'Late') {
        cell.classList.add('late-day');
        tooltip.innerHTML = `<strong>Late Entry Warning</strong><br>IN: ${log.in}<br>OUT: ${log.out}<br>Penalty Deducted: ₹${log.deductions}`;
      } else if (log.status === 'Half-Day') {
        cell.classList.add('half-day');
        tooltip.innerHTML = `<strong>Half-Day Shift</strong><br>IN: ${log.in}<br>OUT: ${log.out}<br>Duration: ${log.duration} hrs`;
      } else if (log.status === 'Absent') {
        cell.classList.add('absent');
        tooltip.innerHTML = `<strong>Absent (No Clock Log)</strong><br>Unpaid Leave`;
      }
      cell.appendChild(dot);
      cell.appendChild(tooltip);
    } else if (dayOfWeek === 4) {
      cell.classList.add('weekly-off');
      tooltip.innerHTML = `<strong>Thursday Off Day</strong><br>Weekly Day Off`;
      cell.appendChild(tooltip);
    } else {
      const todayLimit = new Date();
      let joinedDate = new Date(currentCalendarEmployee.doj);
      
      const empPunches = attendance.filter(a => a.empCode === currentCalendarEmployee.id);
      if (empPunches.length > 0) {
        const dates = empPunches.map(a => a.date);
        dates.sort();
        const minPunchDate = new Date(dates[0]);
        if (minPunchDate < joinedDate) {
          joinedDate = minPunchDate;
        }
      }
      
      if (dateObj > todayLimit) {
        tooltip.innerHTML = `<strong>Upcoming Date</strong>`;
      } else if (dateObj < joinedDate) {
        tooltip.innerHTML = `<strong>Prior to Joining</strong>`;
      } else {
        cell.classList.add('absent');
        tooltip.innerHTML = `<strong>Absent (No Clock Log)</strong><br>Unpaid Leave`;
        cell.appendChild(dot);
      }
      cell.appendChild(tooltip);
    }

    // --- INLINE EDIT: single-click to edit IN/OUT ---
    cell.style.cursor = 'pointer';
    cell.title = 'Click to edit punch times';
    cell.addEventListener('click', () => {
          const existingLog = attendance.find(a => a.empCode === currentCalendarEmployee.id && a.date === dayStr);
          
          document.getElementById('edit-day-emp-code').value = currentCalendarEmployee.id;
          document.getElementById('edit-day-emp-name').value = `${currentCalendarEmployee.id} - ${currentCalendarEmployee.name}`;
          document.getElementById('edit-day-date').value = dayStr;
          
          let inVal = '';
          let outVal = '';
          if (existingLog) {
            inVal = existingLog.in ? existingLog.in.substring(0, 5) : '';
            outVal = existingLog.out ? existingLog.out.substring(0, 5) : '';
            document.getElementById('edit-day-absent').checked = false;
          } else {
            inVal = '';
            outVal = '';
            document.getElementById('edit-day-absent').checked = true;
          }
          
          document.getElementById('edit-day-in').value = inVal;
          document.getElementById('edit-day-out').value = outVal;
          
          const toggleInputs = () => {
            const isAbsent = document.getElementById('edit-day-absent').checked;
            document.getElementById('edit-day-in').disabled = isAbsent;
            document.getElementById('edit-day-out').disabled = isAbsent;
            if (isAbsent) {
              document.getElementById('edit-day-in').required = false;
            } else {
              document.getElementById('edit-day-in').required = true;
            }
          };
          toggleInputs();
          
          const checkEl = document.getElementById('edit-day-absent');
          const newCheckEl = checkEl.cloneNode(true);
          checkEl.parentNode.replaceChild(newCheckEl, checkEl);
          newCheckEl.addEventListener('change', toggleInputs);
          
          document.getElementById('modal-edit-day-attendance').classList.add('active');
        });

    grid.appendChild(cell);
  }
}

// 5. LOANS & ADVANCES LEDGER
async function loadLoansLedger() {
  const employees = await apiGet('/api/employees');
  const loans = await apiGet('/api/loans');

  const tableBody = document.getElementById('loans-table-body');
  tableBody.innerHTML = '';

  if (loans.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">No advances logged in the ledger.</td></tr>`;
    return;
  }

  loans.forEach(loan => {
    const emp = employees.find(e => e.id === loan.empCode);
    const empName = emp ? emp.name : 'Unknown Employee';
    const balance = loan.amount - loan.repaid;
    
    let statusLabel = 'Active Repaying';
    let statusClass = 'badge-amber';
    if (balance <= 0) {
      statusLabel = 'Fully Repaid';
      statusClass = 'badge-emerald';
    }

    const emiText = loan.emi && loan.emi > 0 ? `₹${loan.emi.toLocaleString('en-IN')}` : 'Flexible (No EMI)';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><span class="badge badge-indigo">${loan.id}</span></td>
      <td>
        <div class="emp-info">
          <span class="font-semibold">${empName}</span>
          <span class="text-muted small-text">${loan.empCode}</span>
        </div>
      </td>
      <td>₹${loan.amount.toLocaleString('en-IN')}</td>
      <td>${emiText}</td>
      <td class="font-bold text-indigo">₹${balance.toLocaleString('en-IN')}</td>
      <td><span class="badge ${statusClass}">${statusLabel}</span></td>
      <td>${loan.date}</td>
      <td>${loan.reason}</td>
      <td class="text-right">
        <button class="action-icon-btn btn-edit-loan" data-id="${loan.id}" title="Edit Loan"><i data-lucide="edit-3"></i></button>
        <button class="action-icon-btn btn-delete-loan text-rose" data-id="${loan.id}" title="Delete Advance" style="margin-left: 8px;"><i data-lucide="trash-2"></i></button>
      </td>`;
    tableBody.appendChild(tr);
  });
  
  document.querySelectorAll('.btn-edit-loan').forEach(btn => {
    btn.addEventListener('click', () => openLoanForm('EDIT', btn.dataset.id));
  });

  document.querySelectorAll('.btn-delete-loan').forEach(btn => {
    btn.addEventListener('click', async () => {
      const loanId = btn.dataset.id;
      if (confirm(`Are you sure you want to delete Advance ${loanId}? This will remove all associated repayment records.`)) {
        const res = await apiPost(`/api/loans/${loanId}`, {}, 'DELETE');
        if (res && res.error) {
          showToast(res.error, "error");
        } else {
          showToast(`Advance ${loanId} deleted successfully!`);
          loadLoansLedger();
          loadDashboard();
        }
      }
    });
  });

  lucide.createIcons();
}

async function openLoanForm(mode, loanId = null) {
  const form = document.getElementById('form-loan');
  form.reset();
  
  document.getElementById('loan-form-mode').value = mode;
  document.getElementById('loan-form-id').value = loanId || '';
  
  if (mode === 'EDIT') {
    document.getElementById('loan-modal-title').textContent = 'Edit Payroll Advance';
    const loans = await apiGet('/api/loans');
    const loan = loans.find(l => l.id === loanId);
    if (loan) {
      document.getElementById('loan-emp-code').value = loan.empCode;
      document.getElementById('loan-amount').value = loan.amount;
      document.getElementById('loan-emi').value = loan.emi || '';
      document.getElementById('loan-tenure').value = loan.tenure || '';
      document.getElementById('loan-date').value = loan.date;
      document.getElementById('loan-reason').value = loan.reason;
    }
  } else {
    document.getElementById('loan-modal-title').textContent = 'Issue Payroll Advance';
    document.getElementById('loan-date').value = new Date().toISOString().split('T')[0];
  }
  
  document.getElementById('modal-loan').classList.add('active');
}

// 6. PAYROLL SHEET ENGINE
let CURRENT_PAYROLL_DATA = null;

async function executePayrollCalculation() {
  const targetMonth = document.getElementById('payroll-month').value;
  CURRENT_PAYROLL_DATA = await apiPost('/api/payroll/calculate', { month: targetMonth });

  const tableBody = document.getElementById('payroll-table-body');
  tableBody.innerHTML = '';

  if (!CURRENT_PAYROLL_DATA.records || CURRENT_PAYROLL_DATA.records.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="11" class="text-center py-4 text-muted">Failed to parse calculations data.</td></tr>`;
    return;
  }

  document.getElementById('payroll-status-banner').style.display = 'flex';
  document.getElementById('payroll-banner-title').textContent = `${targetMonth} Calculated Payroll Sheets`;

  CURRENT_PAYROLL_DATA.records.forEach(rec => {
    const tr = document.createElement('tr');
    
    // Display appropriate basic representation for Hourly vs Fixed
    let basicDesc = '';
    if (rec.salaryType === 'Hourly') {
      basicDesc = `<div>₹${rec.basic.toLocaleString('en-IN')}</div><div class="text-muted small-text">${rec.totalHours} hrs @ ₹${rec.hourlyRate}/Hr</div>`;
    } else {
      basicDesc = `₹${rec.basic.toLocaleString('en-IN')}`;
    }

    let grossDesc = `₹${rec.gross.toLocaleString('en-IN')}`;
    if (rec.attendanceBonus > 0) {
      grossDesc += `<div class="text-emerald small-text font-semibold">+₹${rec.attendanceBonus.toLocaleString('en-IN')} Bonus</div>`;
    }

    tr.innerHTML = `
      <td><span class="badge badge-indigo">${rec.empId}</span></td>
      <td><strong>${rec.name}</strong></td>
      <td>${basicDesc}</td>
      <td>${grossDesc}</td>
      <td class="text-rose font-semibold">₹${rec.latePenalty.toLocaleString('en-IN')}</td>
      <td>₹${rec.pfEmp.toLocaleString('en-IN')}</td>
      <td>₹${rec.esiEmp.toLocaleString('en-IN')}</td>
      <td>₹${rec.pt.toLocaleString('en-IN')} (${rec.pt > 0 ? 'Applicable' : 'Exempt'})</td>
      <td class="text-rose font-semibold">₹${rec.advanceEmi.toLocaleString('en-IN')}</td>
      <td class="font-bold text-indigo">₹${rec.net.toLocaleString('en-IN')}</td>
      <td><span class="badge badge-cyan">${rec.salaryType === 'Hourly' ? 'Hourly' : 'Fixed Monthly'}</span></td>`;
    tableBody.appendChild(tr);
  });

  lucide.createIcons();
}

async function lockPayroll() {
  if (!CURRENT_PAYROLL_DATA) return;
  
  if (confirm(`Confirm locking payroll sheets for ${CURRENT_PAYROLL_DATA.month}? This posts EMI transactions, records repay balances, and saves history.`)) {
    const res = await apiPost('/api/payroll/lock', CURRENT_PAYROLL_DATA);
    if (res.success) {
      showToast(res.message);
      document.getElementById('payroll-status-banner').style.display = 'none';
      
      const tableBody = document.getElementById('payroll-table-body');
      tableBody.innerHTML = `
        <tr>
          <td colspan="11" class="text-center py-4 text-muted">
            Payroll locked. Select a month to recalculate or inspect reports.
          </td>
        </tr>`;
    }
  }
}

// 7. COMPLIANCE & CHALLANS CONTROLLER
async function compileComplianceStatements() {
  const targetMonth = document.getElementById('reports-month').value;
  const data = await apiPost('/api/payroll/calculate', { month: targetMonth });

  let totalPFBaseWage = 0;
  let totalPFEmp = 0;
  let totalPFEmpr = 0;

  let totalESIGross = 0;
  let totalESIEmp = 0;
  let totalESIEmpr = 0;

  const ptMap = {
    "MH": { name: "Maharashtra", subs: 0, sum: 0 },
    "KA": { name: "Karnataka", subs: 0, sum: 0 },
    "WB": { name: "West Bengal", subs: 0, sum: 0 },
    "TN": { name: "Tamil Nadu", subs: 0, sum: 0 },
    "AP": { name: "Andhra Pradesh", subs: 0, sum: 0 },
    "GJ": { name: "Gujarat", subs: 0, sum: 0 }
  };

  data.records.forEach(rec => {
    if (rec.pfEmp > 0) {
      totalPFBaseWage += Math.min(rec.basic, 15000);
      totalPFEmp += rec.pfEmp;
      totalPFEmpr += rec.pfEmpr;
    }
    if (rec.esiEmp > 0) {
      totalESIGross += rec.gross;
      totalESIEmp += rec.esiEmp;
      totalESIEmpr += rec.esiEmpr;
    }
    const emp = LOCAL_DB.employees.find(e => e.id === rec.empId);
    if (emp && emp.compliance.ptState !== "None" && ptMap[emp.compliance.ptState]) {
      ptMap[emp.compliance.ptState].subs++;
      ptMap[emp.compliance.ptState].sum += rec.pt;
    }
  });

  document.getElementById('pf-base-wage').textContent = `₹${totalPFBaseWage.toLocaleString('en-IN')}`;
  document.getElementById('pf-emp-share').textContent = `₹${totalPFEmp.toLocaleString('en-IN')}`;
  document.getElementById('pf-empr-share').textContent = `₹${totalPFEmpr.toLocaleString('en-IN')}`;
  document.getElementById('pf-total-due').textContent = `₹${(totalPFEmp + totalPFEmpr).toLocaleString('en-IN')}`;

  document.getElementById('pf-split-8').textContent = `₹${Math.round(totalPFBaseWage * 0.0833).toLocaleString('en-IN')}`;
  document.getElementById('pf-split-3').textContent = `₹${Math.round(totalPFBaseWage * 0.0367).toLocaleString('en-IN')}`;
  document.getElementById('pf-split-05').textContent = `₹${Math.round(totalPFBaseWage * 0.005).toLocaleString('en-IN')}`;
  document.getElementById('pf-split-11').textContent = `₹${Math.round(totalPFBaseWage * 0.0111).toLocaleString('en-IN')}`;

  document.getElementById('esi-gross-wage').textContent = `₹${totalESIGross.toLocaleString('en-IN')}`;
  document.getElementById('esi-emp-share').textContent = `₹${totalESIEmp.toLocaleString('en-IN')}`;
  document.getElementById('esi-empr-share').textContent = `₹${totalESIEmpr.toLocaleString('en-IN')}`;
  document.getElementById('esi-total-due').textContent = `₹${(totalESIEmp + totalESIEmpr).toLocaleString('en-IN')}`;

  const ptBody = document.getElementById('pt-report-rows');
  ptBody.innerHTML = '';
  
  Object.keys(ptMap).forEach(stateCode => {
    const state = ptMap[stateCode];
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><span class="badge badge-indigo">${stateCode}</span></td>
      <td><strong>${state.name}</strong></td>
      <td>${state.subs} Active Employees</td>
      <td class="font-bold text-indigo">₹${state.sum.toLocaleString('en-IN')}</td>`;
    ptBody.appendChild(tr);
  });
  
  lucide.createIcons();
}

// 8. INTERACTIVE PAYSLIP GENERATOR PORTAL
async function setupPayslipPortal() {
  const employees = await apiGet('/api/employees');
  const empSelect = document.getElementById('payslip-emp');
  empSelect.innerHTML = '';

  employees.forEach(emp => {
    const opt = document.createElement('option');
    opt.value = emp.id;
    opt.textContent = `${emp.id} - ${emp.name}`;
    empSelect.appendChild(opt);
  });
}

async function compileAndPreviewPayslip() {
  const empId = document.getElementById('payslip-emp').value;
  const rangeMode = document.getElementById('payslip-range-mode').value;
  const employees = await apiGet('/api/employees');
  const emp = employees.find(e => e.id === empId);

  if (!emp) {
    showToast("Invalid employee selected", "error");
    return;
  }

  let finalBasic = 0;
  let finalHra = 0;
  let finalAllowances = 0;
  let finalOtPay = 0;
  let finalMonthlyBonus = 0;
  let finalPF = 0;
  let finalESI = 0;
  let finalPT = 0;
  let finalLate = 0;
  let finalLoan = 0;
  let daysWorked = 0;
  let workedHours = 0;
  let durationLabel = '';

  if (rangeMode === 'single') {
    const targetMonth = document.getElementById('payslip-single-month').value;
    const calc = await apiPost('/api/payroll/calculate', { month: targetMonth });
    const rec = calc.records.find(r => r.empId === empId);
    
    if (!rec) {
      showToast(`Calculation sheet not compiled for ${targetMonth}`, "error");
      return;
    }

    finalBasic = rec.basic;
    finalHra = rec.hra;
    finalAllowances = rec.allowances + (rec.attendanceBonus || 0);
    finalOtPay = rec.otPay;
    finalMonthlyBonus = rec.monthlyBonus || 0;
    finalPF = rec.pfEmp;
    finalESI = rec.esiEmp;
    finalPT = rec.pt;
    finalLate = rec.latePenalty;
    finalLoan = rec.advanceEmi;
    daysWorked = rec.daysWorked;
    workedHours = rec.totalHours || 0;
    durationLabel = targetMonth;
  } else {
    const fromMonth = document.getElementById('payslip-range-from').value;
    const toMonth = document.getElementById('payslip-range-to').value;

    const months = [];
    if (fromMonth <= toMonth) {
      let curr = fromMonth;
      while (curr <= toMonth) {
        months.push(curr);
        const [y, m] = curr.split('-').map(Number);
        const next = new Date(y, m, 1);
        curr = `${next.getFullYear()}-${(next.getMonth() + 1).toString().padStart(2, '0')}`;
      }
    }

    if (months.length === 0) {
      showToast("Invalid Date range selected", "error");
      return;
    }

    for (const m of months) {
      const calc = await apiPost('/api/payroll/calculate', { month: m });
      const rec = calc.records.find(r => r.empId === empId);
      if (rec) {
        finalBasic += rec.basic;
        finalHra += rec.hra;
        finalAllowances += rec.allowances + (rec.attendanceBonus || 0);
        finalOtPay += rec.otPay;
        finalMonthlyBonus += (rec.monthlyBonus || 0);
        finalPF += rec.pfEmp;
        finalESI += rec.esiEmp;
        finalPT += rec.pt;
        finalLate += rec.latePenalty;
        finalLoan += rec.advanceEmi;
        daysWorked += rec.daysWorked;
        workedHours += (rec.totalHours || 0);
      }
    }
    durationLabel = `${fromMonth} to ${toMonth}`;
  }

  const grossEarnings = finalBasic + finalHra + finalAllowances + finalOtPay + finalMonthlyBonus;
  const totalDeductions = finalPF + finalESI + finalPT + finalLate + finalLoan;
  const netPayable = grossEarnings - totalDeductions;

  document.getElementById('ps-duration-label').textContent = durationLabel;
  document.getElementById('ps-emp-code').textContent = emp.id;
  document.getElementById('ps-emp-name').textContent = emp.name;
  document.getElementById('ps-emp-designation').textContent = emp.designation;
  document.getElementById('ps-emp-dept').textContent = emp.department;
  document.getElementById('ps-emp-doj').textContent = emp.doj;
  
  document.getElementById('ps-bank-name').textContent = emp.bank.name;
  document.getElementById('ps-bank-acc').textContent = emp.bank.account;
  document.getElementById('ps-bank-ifsc').textContent = emp.bank.ifsc;
  
  // Custom Days/Hours description
  if (emp.salary.type === 'Hourly') {
    document.getElementById('ps-worked-days').innerHTML = `<span>${workedHours} Hours (Hourly)</span>`;
  } else {
    document.getElementById('ps-worked-days').innerHTML = `<span>${daysWorked} / 22 Days</span>`;
  }

  // Earnings
  const earnBasicTd = document.getElementById('ps-earn-basic');
  if (emp.salary.type === 'Hourly') {
    // Show hours breakdown inside description
    earnBasicTd.previousElementSibling.textContent = `Basic Salary (Hourly: ${workedHours} hrs @ ₹${emp.salary.hourlyRate}/hr)`;
  } else {
    earnBasicTd.previousElementSibling.textContent = `Basic Salary (Fixed Monthly)`;
  }

  earnBasicTd.textContent = `₹${finalBasic.toLocaleString('en-IN')}`;
  document.getElementById('ps-earn-hra').textContent = `₹${finalHra.toLocaleString('en-IN')}`;
  document.getElementById('ps-earn-allowance').textContent = `₹${finalAllowances.toLocaleString('en-IN')}`;
  document.getElementById('ps-earn-ot').textContent = `₹${finalOtPay.toLocaleString('en-IN')}`;
  document.getElementById('ps-earn-bonus').textContent = `₹${finalMonthlyBonus.toLocaleString('en-IN')}`;

  // Deductions
  document.getElementById('ps-ded-pf').textContent = `₹${finalPF.toLocaleString('en-IN')}`;
  document.getElementById('ps-ded-esi').textContent = `₹${finalESI.toLocaleString('en-IN')}`;
  document.getElementById('ps-ded-pt').textContent = `₹${finalPT.toLocaleString('en-IN')}`;
  document.getElementById('ps-ded-late').textContent = `₹${finalLate.toLocaleString('en-IN')}`;
  document.getElementById('ps-ded-loan').textContent = `₹${finalLoan.toLocaleString('en-IN')}`;

  // Totals
  document.getElementById('ps-total-earnings').textContent = `₹${grossEarnings.toLocaleString('en-IN')}`;
  document.getElementById('ps-total-deductions').textContent = `₹${totalDeductions.toLocaleString('en-IN')}`;
  document.getElementById('ps-net-payable').textContent = `₹${netPayable.toLocaleString('en-IN')}`;

  // Dynamically set company info from settings
  const settings = await apiGet('/api/settings');
  document.getElementById('ps-company-name').textContent = settings.company.name;
  document.getElementById('ps-company-address').textContent = settings.company.address;
  const gstEl = document.getElementById('ps-company-gst');
  if (gstEl) {
    gstEl.textContent = settings.company.gst ? `GSTIN: ${settings.company.gst}` : '';
    gstEl.style.display = settings.company.gst ? 'block' : 'none';
  }
  const logoEl = document.getElementById('ps-company-logo');
  if (logoEl && settings.company && settings.company.logoBase64) {
    logoEl.src = settings.company.logoBase64;
  }

  document.getElementById('payslip-preview-area').classList.remove('d-none');
  showToast("Payslip compiled successfully. Ready for printing!");
}

// 9. SYSTEM SETTINGS CONTROLLER
async function loadSystemSettings() {
  const settings = await apiGet('/api/settings');

  document.getElementById('set-company-name').value = settings.company.name;
  document.getElementById('set-company-address').value = settings.company.address;
  document.getElementById('set-company-pan').value = settings.company.pan;
  document.getElementById('set-company-tan').value = settings.company.tan;
  document.getElementById('set-company-gst').value = settings.company.gst || '';
  document.getElementById('set-company-reg').value = settings.company.registration;

  document.getElementById('set-rule-start').value = settings.rules.workStart;
  document.getElementById('set-rule-end').value = settings.rules.workEnd;
  document.getElementById('set-rule-grace').value = settings.rules.gracePeriod;
  document.getElementById('set-rule-late').value = settings.rules.latePenaltyMin;
  document.getElementById('set-rule-early').value = settings.rules.earlyPenaltyMin;

  applyThemeAccent(settings.themeColor || '#8b5cf6');
}

// --- Dynamic Punch Log operations ---
async function quickPunch(mode) {
  const empCode = document.getElementById('quick-punch-emp').value;
  if (!empCode) {
    showToast("Please select an employee for quick clocking", "error");
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const timeStr = new Date().toLocaleTimeString('en-GB');
  
  const payload = { empCode, date: todayStr, time: timeStr };
  const res = await apiPost('/api/attendance', payload);
  
  if (res.error) {
    showToast(res.error, "error");
  } else if (res.success === false) {
    showToast(res.message, "error");
  } else {
    showToast(`Clocked ${mode} recorded for ${empCode} at ${timeStr}!`);
    loadDashboard();
    loadAttendancePortal();
  }
}

// --- File logs parsers ---
function parseImportedFile(file) {
  const format = document.getElementById('import-format').value;
  const reader = new FileReader();

  if (format === 'EXCEL') {
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        // Convert sheet to 2D json grid (array of rows)
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
        
        const res = await apiPost('/api/attendance/bulk', { format: 'EXCEL', rows });
        
        if (res.error) {
          showToast(res.error, "error");
        } else {
          showToast(`Import Success! Processed: ${res.parsedCount} punches. Skips: ${res.skippedCount}.`);
          document.getElementById('modal-import').classList.remove('active');
          loadDashboard();
          loadAttendancePortal();
        }
      } catch (err) {
        console.error("Excel import processing error:", err);
        showToast("Failed to parse Excel file. Please ensure it is in the correct format.", "error");
      }
    };
    reader.readAsArrayBuffer(file);
  } else {
    reader.onload = async (e) => {
      const dataStr = e.target.result;
      const res = await apiPost('/api/attendance/bulk', { format, dataStr });

      if (res.error) {
        showToast(res.error, "error");
      } else {
        showToast(`Import Success! Processed: ${res.parsedCount} punches. Skips: ${res.skippedCount}.`);
        document.getElementById('modal-import').classList.remove('active');
        loadDashboard();
        loadAttendancePortal();
      }
    };
    reader.readAsText(file);
  }
}

// --- Setup Form utilities & modals handlers ---

function openEmployeeForm(mode = 'ADD', id = null) {
  const form = document.getElementById('form-employee');
  form.reset();
  
  document.getElementById('emp-doj').value = new Date().toISOString().split('T')[0];
  document.getElementById('emp-form-mode').value = mode;

  if (mode === 'ADD') {
    document.getElementById('emp-modal-title').textContent = 'Register New Employee';
    document.getElementById('emp-id').readOnly = false;
    
    // Default scheme fixed
    document.getElementById('emp-salary-type').value = 'Fixed';
    document.getElementById('salary-group-fixed').classList.remove('hidden');
    document.getElementById('salary-group-hourly').classList.add('hidden');
    
    // Set validation required rules
    document.getElementById('emp-salary-basic').required = true;
    document.getElementById('emp-salary-hra').required = true;
    document.getElementById('emp-salary-hourly-rate').required = false;
  } else {
    document.getElementById('emp-modal-title').textContent = `Edit Profile Details (${id})`;
    document.getElementById('emp-id').readOnly = true;
    
    apiGet(`/api/employees/${id}`).then(emp => {
      if (emp) {
        document.getElementById('emp-id').value = emp.id;
        document.getElementById('emp-name').value = emp.name;
        document.getElementById('emp-designation').value = emp.designation;
        document.getElementById('emp-department').value = emp.department;
        document.getElementById('emp-doj').value = emp.doj;
        document.getElementById('emp-contact').value = emp.contact;

        const sType = emp.salary.type || 'Fixed';
        document.getElementById('emp-salary-type').value = sType;
        
        if (sType === 'Hourly') {
          document.getElementById('salary-group-fixed').classList.add('hidden');
          document.getElementById('salary-group-hourly').classList.remove('hidden');
          document.getElementById('emp-salary-basic').required = false;
          document.getElementById('emp-salary-hra').required = false;
          document.getElementById('emp-salary-hourly-rate').required = true;
        } else {
          document.getElementById('salary-group-fixed').classList.remove('hidden');
          document.getElementById('salary-group-hourly').classList.add('hidden');
          document.getElementById('emp-salary-basic').required = true;
          document.getElementById('emp-salary-hra').required = true;
          document.getElementById('emp-salary-hourly-rate').required = false;
        }

        document.getElementById('emp-salary-basic').value = emp.salary.basic || 0;
        document.getElementById('emp-salary-hra').value = emp.salary.hra || 0;
        document.getElementById('emp-salary-hourly-rate').value = emp.salary.hourlyRate || 0;
        
        document.getElementById('emp-salary-allowances').value = emp.salary.allowances || 0;
        document.getElementById('emp-salary-ot').value = emp.salary.otRate || 0;

        document.getElementById('emp-comp-pf').checked = emp.compliance.pf;
        document.getElementById('emp-comp-esi').checked = emp.compliance.esi;
        document.getElementById('emp-comp-pt').value = emp.compliance.ptState;

        document.getElementById('emp-bank-name').value = emp.bank.name;
        document.getElementById('emp-bank-account').value = emp.bank.account;
        document.getElementById('emp-bank-ifsc').value = emp.bank.ifsc;
        document.getElementById('emp-bank-method').value = emp.bank.method;
      }
    });
  }

  document.querySelectorAll('.form-tab-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.form-tab-panel').forEach(panel => panel.classList.remove('active'));
  document.querySelector('.form-tab-btn[data-tab="tab-basic"]').classList.add('active');
  document.getElementById('tab-basic').classList.add('active');

  document.getElementById('modal-employee').classList.add('active');
}

// --- DOM Initialization & Core Event Bindings ---
async function compileAndPrintAttendanceReport(month) {
  const employees = await apiGet('/api/employees');
  const attendance = await apiGet('/api/attendance');
  const settings = await apiGet('/api/settings');
  
  const printContainer = document.getElementById('attendance-report-print-template');
  printContainer.innerHTML = '';
  
  const [y, m] = month.split('-').map(Number);
  const dateObj = new Date(y, m - 1, 1);
  const monthName = dateObj.toLocaleString('default', { month: 'long', year: 'numeric' });
  
  let hasData = false;
  
  employees.forEach(emp => {
    const empLogs = attendance.filter(a => a.empCode === emp.id && a.date.startsWith(month));
    if (empLogs.length === 0) return;
    hasData = true;
    
    empLogs.sort((a, b) => a.date.localeCompare(b.date));
    
    const pageDiv = document.createElement('div');
    pageDiv.className = 'attendance-report-page';
    
    let tableRows = '';
    empLogs.forEach(log => {
      tableRows += `
        <tr>
          <td>${log.date}</td>
          <td>${log.in || '--'}</td>
          <td>${log.out || '--'}</td>
          <td>${log.overtime || 0} hrs</td>
        </tr>`;
    });
    
    pageDiv.innerHTML = `
      <div class="attendance-report-header" style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #000000; padding-bottom:12px; margin-bottom:20px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <img src="logo.png" alt="Company Logo" style="width:52px; height:auto; border-radius:6px; object-fit:contain;">
          <div>
            <h3 style="margin:0; font-size:16pt; font-weight:800;">${settings.company.name}</h3>
            <p style="margin:2px 0 0 0; font-size:9pt; color:#475569;">${settings.company.address || ''}</p>
            ${settings.company.gst ? `<p style="margin:2px 0 0 0; font-size:9pt; font-weight:600; color:#475569;">GSTIN: ${settings.company.gst}</p>` : ''}
          </div>
        </div>
        <div style="text-align:right;">
          <h3 style="margin:0; font-size:14pt; font-weight:800; color:#000000;">Attendance Statement</h3>
          <span style="font-size:10pt; font-weight:600; color:#475569;">${monthName}</span>
        </div>
      </div>
      <div class="attendance-report-meta" style="margin-top:15px; margin-bottom:20px;">
        <div><strong>Employee Name:</strong> ${emp.name}</div>
        <div><strong>Employee Code:</strong> ${emp.id}</div>
        <div><strong>Month:</strong> ${monthName}</div>
        <div><strong>Department:</strong> ${emp.department}</div>
      </div>
      <table class="attendance-report-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Clock IN</th>
            <th>Clock OUT</th>
            <th>Overtime (Hours)</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    `;
    
    printContainer.appendChild(pageDiv);
  });
  
  if (!hasData) {
    showToast("No attendance logs found for " + monthName, "error");
    return;
  }
  
  document.body.classList.add('printing-attendance-report');
  window.print();
  document.body.classList.remove('printing-attendance-report');
}

// --- CLIENT-SIDE PDF GENERATION USING JSPDF & JSPDF-AUTOTABLE ---
async function generateEmployeeAttendancePDF(empId, month) {
  const employees = await apiGet('/api/employees');
  const emp = employees.find(e => e.id === empId);
  if (!emp) {
    showToast("Selected employee not found!", "error");
    return;
  }
  
  const attendance = await apiGet('/api/attendance');
  const settings = await apiGet('/api/settings');
  
  // Calculate days of the month
  const [yearStr, monthStr] = month.split('-');
  const year = parseInt(yearStr);
  const monthIdx = parseInt(monthStr) - 1;
  const totalDays = new Date(year, monthIdx + 1, 0).getDate();
  
  const monthName = new Date(year, monthIdx, 1).toLocaleString('default', { month: 'long', year: 'numeric' });
  
  let presentCount = 0;
  let absentCount = 0;
  let halfDayCount = 0;
  let offCount = 0;
  let totalHours = 0;
  let totalOT = 0;
  
  const tableData = [];
  
  for (let d = 1; d <= totalDays; d++) {
    const dayStr = `${yearStr}-${monthStr}-${d.toString().padStart(2, '0')}`;
    const dateObj = new Date(year, monthIdx, d);
    const dayOfWeek = dateObj.getDay();
    const dayName = dateObj.toLocaleString('default', { weekday: 'short' });
    
    let status = 'Absent';
    let clockIn = '--';
    let clockOut = '--';
    let duration = 0;
    let ot = 0;
    
    const log = attendance.find(a => a.empCode === empId && a.date === dayStr);
    
    if (log) {
      status = log.status;
      clockIn = log.in || '--';
      clockOut = log.out || '--';
      duration = log.duration || 0;
      ot = log.overtime || 0;
      
      if (status === 'Present' || status === 'Late') presentCount++;
      else if (status === 'Half-Day') halfDayCount++;
      else if (status === 'Absent') absentCount++;
      
      totalHours += duration;
      totalOT += ot;
    } else if (dayOfWeek === 4) {
      status = 'Weekly Off';
      clockIn = '--';
      clockOut = '--';
      offCount++;
    } else {
      const todayLimit = new Date();
      let joinedDate = new Date(emp.doj);
      
      const empPunches = attendance.filter(a => a.empCode === emp.id);
      if (empPunches.length > 0) {
        const dates = empPunches.map(a => a.date);
        dates.sort();
        const minPunchDate = new Date(dates[0]);
        if (minPunchDate < joinedDate) {
          joinedDate = minPunchDate;
        }
      }
      
      if (dateObj > todayLimit) {
        status = '--';
      } else if (dateObj < joinedDate) {
        status = '--';
      } else {
        status = 'Absent';
        absentCount++;
      }
    }
    
    tableData.push([
      `${d.toString().padStart(2, '0')}-${monthStr}-${yearStr} (${dayName})`,
      status,
      clockIn,
      clockOut,
      duration > 0 ? `${duration} hrs` : '--',
      ot > 0 ? `${ot} hrs` : '--'
    ]);
  }
  
  // Initialize jsPDF
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  
  // --- Add Company Logo at top-left (28x28mm) ---
  const logoDataUrl = (settings.company && settings.company.logoBase64) || await loadImageAsBase64('logo.png');
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 12, 6, 28, 28);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(12, 6, 28, 28, 'S');
  }
  
  // Custom Typography & Aesthetics — text starts after logo (x=44)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(139, 92, 246); // Theme Accent Color (Indigo)
  doc.text(settings.company.name, 44, 14);
  
  doc.setFontSize(8);
  doc.setFont(undefined, 'normal');
  doc.setTextColor(100, 116, 139); // Slate Gray
  doc.text(settings.company.address || '', 44, 20);
  if (settings.company.gst) {
    doc.setFont(undefined, 'bold');
    doc.text(`GSTIN: ${settings.company.gst}`, 44, 25);
    doc.setFont(undefined, 'normal');
  }
  
  // Report title on the right
  doc.setFontSize(12);
  doc.setFont(undefined, 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text('Monthly Attendance Statement', 196, 14, { align: 'right' });
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(monthName, 196, 20, { align: 'right' });
  
  // Divider
  doc.setDrawColor(139, 92, 246);
  doc.setLineWidth(0.8);
  doc.line(12, 37, 199, 37);
  
  // Employee Profile Grid
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59); // Dark Slate
  
  doc.setFont(undefined, 'bold');
  doc.text("Employee Code:", 14, 43);
  doc.setFont(undefined, 'normal');
  doc.text(emp.id, 47, 43);
  
  doc.setFont(undefined, 'bold');
  doc.text("Employee Name:", 14, 49);
  doc.setFont(undefined, 'normal');
  doc.text(emp.name, 47, 49);
  
  doc.setFont(undefined, 'bold');
  doc.text("Department:", 14, 55);
  doc.setFont(undefined, 'normal');
  doc.text(emp.department, 47, 55);
  
  doc.setFont(undefined, 'bold');
  doc.text("Designation:", 110, 43);
  doc.setFont(undefined, 'normal');
  doc.text(emp.designation, 138, 43);
  
  doc.setFont(undefined, 'bold');
  doc.text("Date of Joining:", 110, 49);
  doc.setFont(undefined, 'normal');
  doc.text(emp.doj, 138, 49);
  
  doc.setFont(undefined, 'bold');
  doc.text("Salary Scheme:", 110, 55);
  doc.setFont(undefined, 'normal');
  doc.text(emp.salary.type === 'Hourly' ? `Hourly (Rs.${emp.salary.hourlyRate}/hr)` : `Fixed Monthly`, 138, 55);
  
  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 59, 196, 59);
  
  // Summary Stats Header
  doc.setFontSize(11);
  doc.setFont(undefined, 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text("MONTHLY ATTENDANCE SUMMARY", 14, 66);
  
  // Summary Slabs
  doc.setFontSize(9);
  doc.setFont(undefined, 'bold');
  
  // Box 1
  doc.setFillColor(243, 244, 246);
  doc.rect(14, 69, 42, 16, "F");
  doc.setTextColor(75, 85, 99);
  doc.text("Present / Half-Days", 18, 74);
  doc.setTextColor(17, 24, 39);
  doc.setFont(undefined, 'bold');
  doc.text(`${presentCount} Pres / ${halfDayCount} HD`, 18, 82);
  
  // Box 2
  doc.setFillColor(243, 244, 246);
  doc.rect(60, 69, 42, 16, "F");
  doc.setTextColor(75, 85, 99);
  doc.text("Absent Days", 64, 74);
  doc.setTextColor(239, 68, 68); // Red
  doc.text(`${absentCount} Absent`, 64, 82);
  
  // Box 3
  doc.setFillColor(243, 244, 246);
  doc.rect(106, 69, 42, 16, "F");
  doc.setTextColor(75, 85, 99);
  doc.text("Total Worked Hours", 110, 74);
  doc.setTextColor(139, 92, 246); // Primary theme color
  doc.text(`${totalHours.toFixed(1)} hrs`, 110, 82);
  
  // Box 4
  doc.setFillColor(243, 244, 246);
  doc.rect(152, 69, 44, 16, "F");
  doc.setTextColor(75, 85, 99);
  doc.text("Total Overtime", 156, 74);
  doc.setTextColor(16, 185, 129); // Emerald
  doc.text(`${totalOT.toFixed(1)} hrs`, 156, 82);
  
  // Table
  doc.autoTable({
    startY: 92,
    head: [['Date', 'Status', 'Clock IN', 'Clock OUT', 'Worked Time', 'Overtime']],
    body: tableData,
    theme: 'striped',
    headStyles: { fillColor: [139, 92, 246], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [249, 250, 251] },
    margin: { top: 88, left: 14, right: 14 },
    styles: { fontSize: 8.5 },
    columnStyles: {
      0: { cellWidth: 40 },
      1: { cellWidth: 24 },
      2: { cellWidth: 26 },
      3: { cellWidth: 26 },
      4: { cellWidth: 26 },
      5: { cellWidth: 26 }
    },
    didParseCell: function(data) {
      if (data.section === 'body') {
        const status = data.row.cells[1].text;
        if (status === 'Present') {
          data.cell.styles.textColor = [16, 185, 129];
        } else if (status === 'Late') {
          data.cell.styles.textColor = [245, 158, 11];
        } else if (status === 'Half-Day') {
          data.cell.styles.textColor = [6, 182, 212];
        } else if (status === 'Absent') {
          data.cell.styles.textColor = [239, 68, 68];
        } else if (status === 'Weekly Off') {
          data.cell.styles.textColor = [107, 114, 128];
        }
      }
    }
  });
  
  doc.save(`Attendance_Report_${emp.id}_${month}.pdf`);
  showToast(`Attendance PDF report for ${emp.name} downloaded successfully!`);
}

document.addEventListener('DOMContentLoaded', async () => {
  startClock();
  await autodetectServer();

  // Populate list dropdown selectors
  const employees = await apiGet('/api/employees');
  const qSelect = document.getElementById('quick-punch-emp');
  const attSelect = document.getElementById('att-emp-code');
  const loanSelect = document.getElementById('loan-emp-code');
  const globalReportEmpOptions = document.getElementById('global-report-emp-options');
  const globalMonthPicker = document.getElementById('global-month-picker');

  qSelect.innerHTML = '<option value="">Quick Punch...</option>';
  attSelect.innerHTML = '<option value="">Select Employee...</option>';
  loanSelect.innerHTML = '<option value="">Select Employee...</option>';
  if (globalReportEmpOptions) globalReportEmpOptions.innerHTML = '';

  const now = new Date();
  const currentMonthYear = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;
  if (globalMonthPicker) globalMonthPicker.value = currentMonthYear;

  employees.forEach(emp => {
    const optText = `${emp.id} - ${emp.name}`;
    qSelect.innerHTML += `<option value="${emp.id}">${optText}</option>`;
    attSelect.innerHTML += `<option value="${emp.id}">${optText}</option>`;
    loanSelect.innerHTML += `<option value="${emp.id}">${optText}</option>`;
    if (globalReportEmpOptions) {
      globalReportEmpOptions.innerHTML += `<option value="${emp.id}">${emp.name} (${emp.department})</option>`;
    }
  });

  // Switch SPA Sheets Tabs
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', async (e) => {
      e.preventDefault();
      const target = link.dataset.target;
      
      document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
      document.querySelectorAll('.content-tab').forEach(t => t.classList.remove('active'));

      link.classList.add('active');
      document.getElementById(target).classList.add('active');

      document.getElementById('page-title').textContent = link.querySelector('span').textContent;

      if (target === 'dashboard') loadDashboard();
      if (target === 'employees') loadEmployees();
      if (target === 'attendance') loadAttendancePortal();
      if (target === 'loans') loadLoansLedger();
      if (target === 'reports') compileComplianceStatements();
      if (target === 'payslips') setupPayslipPortal();
      if (target === 'settings') loadSystemSettings();
    });
  });

  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.querySelector('.app-sidebar').classList.toggle('active');
  });

  loadDashboard();

  // Employee Salary Config type selection change triggers
  document.getElementById('emp-salary-type').addEventListener('change', (e) => {
    const sType = e.target.value;
    const fixedGroup = document.getElementById('salary-group-fixed');
    const hourlyGroup = document.getElementById('salary-group-hourly');
    
    if (sType === 'Hourly') {
      fixedGroup.classList.add('hidden');
      hourlyGroup.classList.remove('hidden');
      document.getElementById('emp-salary-basic').required = false;
      document.getElementById('emp-salary-hra').required = false;
      document.getElementById('emp-salary-hourly-rate').required = true;
    } else {
      fixedGroup.classList.remove('hidden');
      hourlyGroup.classList.add('hidden');
      document.getElementById('emp-salary-basic').required = true;
      document.getElementById('emp-salary-hra').required = true;
      document.getElementById('emp-salary-hourly-rate').required = false;
    }
  });

  // Quick punch clickers
  document.getElementById('quick-punch-in').addEventListener('click', () => quickPunch('IN'));
  document.getElementById('quick-punch-out').addEventListener('click', () => quickPunch('OUT'));

  // Employee CRUD modal triggers
  document.getElementById('btn-add-employee').addEventListener('click', () => openEmployeeForm('ADD'));
  document.getElementById('close-emp-modal').addEventListener('click', () => document.getElementById('modal-employee').classList.remove('active'));
  document.getElementById('btn-cancel-employee').addEventListener('click', () => document.getElementById('modal-employee').classList.remove('active'));

  // Form Sub-tabs within Employee Modals
  document.querySelectorAll('.form-tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const targetPanel = btn.dataset.tab;
      document.querySelectorAll('.form-tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.form-tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(targetPanel).classList.add('active');
    });
  });

  // Save Employee Profile
  document.getElementById('form-employee').addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = document.getElementById('emp-form-mode').value;
    const code = document.getElementById('emp-id').value;

    const payload = {
      id: code,
      name: document.getElementById('emp-name').value,
      designation: document.getElementById('emp-designation').value,
      department: document.getElementById('emp-department').value,
      doj: document.getElementById('emp-doj').value,
      contact: document.getElementById('emp-contact').value,
      salary: {
        type: document.getElementById('emp-salary-type').value,
        basic: parseInt(document.getElementById('emp-salary-basic').value) || 0,
        hra: parseInt(document.getElementById('emp-salary-hra').value) || 0,
        hourlyRate: parseInt(document.getElementById('emp-salary-hourly-rate').value) || 0,
        allowances: parseInt(document.getElementById('emp-salary-allowances').value) || 0,
        otRate: parseInt(document.getElementById('emp-salary-ot').value) || 0
      },
      compliance: {
        pf: document.getElementById('emp-comp-pf').checked,
        esi: document.getElementById('emp-comp-esi').checked,
        ptState: document.getElementById('emp-comp-pt').value
      },
      bank: {
        name: document.getElementById('emp-bank-name').value,
        account: document.getElementById('emp-bank-account').value,
        ifsc: document.getElementById('emp-bank-ifsc').value,
        method: document.getElementById('emp-bank-method').value
      }
    };

    let res;
    if (mode === 'ADD') {
      res = await apiPost('/api/employees', payload);
    } else {
      res = await apiPost(`/api/employees/${code}`, payload, 'PUT');
    }

    if (res.error) {
      showToast(res.error, 'error');
    } else {
      showToast(`Employee profile for ${res.name} saved successfully!`);
      document.getElementById('modal-employee').classList.remove('active');
      loadEmployees();
    }
  });

  document.getElementById('search-emp').addEventListener('input', loadEmployees);
  document.getElementById('filter-dept').addEventListener('change', loadEmployees);

  // Manual Punch Modals
  document.getElementById('btn-manual-punch').addEventListener('click', () => {
    document.getElementById('form-attendance').reset();
    document.getElementById('att-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('modal-attendance').classList.add('active');
  });
  document.getElementById('close-att-modal').addEventListener('click', () => document.getElementById('modal-attendance').classList.remove('active'));
  document.getElementById('btn-cancel-att').addEventListener('click', () => document.getElementById('modal-attendance').classList.remove('active'));

  document.getElementById('form-attendance').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      empCode: document.getElementById('att-emp-code').value,
      date: document.getElementById('att-date').value,
      time: document.getElementById('att-in').value + ":00"
    };

    await apiPost('/api/attendance', payload);
    const outTime = document.getElementById('att-out').value;
    if (outTime) {
      payload.time = outTime + ":00";
      await apiPost('/api/attendance', payload);
    }

    showToast("Manual attendance clock log saved!");
    document.getElementById('modal-attendance').classList.remove('active');
    loadAttendancePortal();
  });

  // Calendar prev/next navigation
  document.getElementById('close-cal-modal').addEventListener('click', () => document.getElementById('modal-calendar').classList.remove('active'));
  document.getElementById('btn-cal-prev').addEventListener('click', async () => {
    changeMonth(-1);
  });
  document.getElementById('btn-cal-next').addEventListener('click', async () => {
    changeMonth(1);
  });

  // Issue Advance Modals
  document.getElementById('btn-issue-loan').addEventListener('click', () => {
    openLoanForm('ADD');
  });
  document.getElementById('close-loan-modal').addEventListener('click', () => document.getElementById('modal-loan').classList.remove('active'));
  document.getElementById('btn-cancel-loan').addEventListener('click', () => document.getElementById('modal-loan').classList.remove('active'));

  document.getElementById('form-loan').addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = document.getElementById('loan-form-mode').value;
    const loanId = document.getElementById('loan-form-id').value;

    const payload = {
      empCode: document.getElementById('loan-emp-code').value,
      amount: parseInt(document.getElementById('loan-amount').value),
      emi: parseInt(document.getElementById('loan-emi').value) || 0,
      tenure: parseInt(document.getElementById('loan-tenure').value) || 0,
      date: document.getElementById('loan-date').value,
      reason: document.getElementById('loan-reason').value
    };

    if (mode === 'EDIT') {
      await apiPost(`/api/loans/${loanId}`, payload, 'PUT');
      showToast(`Advance loan ${loanId} updated successfully!`);
    } else {
      const res = await apiPost('/api/loans', payload);
      showToast(`Advance approved. Loan ID: ${res.id}`);
    }
    document.getElementById('modal-loan').classList.remove('active');
    loadLoansLedger();
  });

  // Import Log Modal
  document.getElementById('btn-import-sheet').addEventListener('click', () => {
    document.getElementById('form-import').reset();
    document.getElementById('import-file-info').classList.add('hidden');
    document.getElementById('btn-submit-import').disabled = true;
    document.getElementById('modal-import').classList.add('active');
  });
  document.getElementById('close-import-modal').addEventListener('click', () => document.getElementById('modal-import').classList.remove('active'));
  document.getElementById('btn-cancel-import').addEventListener('click', () => document.getElementById('modal-import').classList.remove('active'));

  const dragZone = document.getElementById('import-drag-zone');
  const fileInput = document.getElementById('import-file-input');

  document.getElementById('btn-select-file').addEventListener('click', () => fileInput.click());

  dragZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dragZone.classList.add('dragover');
  });

  dragZone.addEventListener('dragleave', () => dragZone.classList.remove('dragover'));

  dragZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dragZone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      handleFileSelected(fileInput.files[0]);
    }
  });

  let selectedImportFile = null;
  function handleFileSelected(file) {
    selectedImportFile = file;
    document.getElementById('import-file-name').textContent = file.name;
    document.getElementById('import-file-info').classList.remove('hidden');
    document.getElementById('btn-submit-import').disabled = false;
  }

  document.getElementById('btn-clear-file').addEventListener('click', () => {
    selectedImportFile = null;
    document.getElementById('import-file-info').classList.add('hidden');
    document.getElementById('btn-submit-import').disabled = true;
    fileInput.value = '';
  });

  document.getElementById('form-import').addEventListener('submit', (e) => {
    e.preventDefault();
    if (selectedImportFile) {
      parseImportedFile(selectedImportFile);
    }
  });

  document.getElementById('btn-run-payroll').addEventListener('click', executePayrollCalculation);
  document.getElementById('btn-lock-payroll').addEventListener('click', lockPayroll);

  document.getElementById('reports-month').addEventListener('change', compileComplianceStatements);
  document.getElementById('btn-print-report').addEventListener('click', () => window.print());

  document.getElementById('btn-generate-payslip').addEventListener('click', compileAndPreviewPayslip);
  document.getElementById('btn-print-payslip').addEventListener('click', () => window.print());

  document.getElementById('payslip-range-mode').addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === 'single') {
      document.getElementById('box-single-month').classList.remove('hidden');
      document.getElementById('box-range-from').classList.add('hidden');
      document.getElementById('box-range-to').classList.add('hidden');
    } else {
      document.getElementById('box-single-month').classList.add('hidden');
      document.getElementById('box-range-from').classList.remove('hidden');
      document.getElementById('box-range-to').classList.remove('hidden');
    }
  });

  // Save Settings forms
  document.getElementById('form-settings-company').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      company: {
        name: document.getElementById('set-company-name').value,
        address: document.getElementById('set-company-address').value,
        pan: document.getElementById('set-company-pan').value,
        tan: document.getElementById('set-company-tan').value,
        gst: document.getElementById('set-company-gst').value,
        registration: document.getElementById('set-company-reg').value
      }
    };
    await apiPost('/api/settings', payload, 'PUT');
    showToast("Company details updated successfully!");
    loadSystemSettings();
  });

  document.getElementById('form-settings-rules').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      rules: {
        workStart: document.getElementById('set-rule-start').value,
        workEnd: document.getElementById('set-rule-end').value,
        gracePeriod: parseInt(document.getElementById('set-rule-grace').value),
        latePenaltyMin: parseInt(document.getElementById('set-rule-late').value),
        earlyPenaltyMin: parseInt(document.getElementById('set-rule-early').value)
      }
    };
    await apiPost('/api/settings', payload, 'PUT');
    showToast("Shift compliance rules updated successfully!");
    loadSystemSettings();
  });

  // Swatch dynamic pickers
  document.querySelectorAll('#theme-swatch-picker .swatch').forEach(swatch => {
    swatch.addEventListener('click', async () => {
      const color = swatch.dataset.color;
      applyThemeAccent(color);
      await apiPost('/api/settings', { themeColor: color }, 'PUT');
      showToast("UI dynamic accent color modified!");
    });
  });

  // Backup handlers
  document.getElementById('btn-export-backup').addEventListener('click', async () => {
    const db = await apiGet('/api/db');
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(db, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute("href", dataStr);
    dlAnchor.setAttribute("download", `pratik_payroll_backup_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();
    showToast("Core database JSON backup downloaded!");
  });

  document.getElementById('restore-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const restored = JSON.parse(evt.target.result);
        const res = await apiPost('/api/db/restore', restored);
        if (res.success) {
          showToast(res.message);
          window.location.reload();
        } else {
          showToast(res.error, "error");
        }
      } catch (err) {
        showToast("Invalid JSON file uploaded", "error");
      }
    };
    reader.readAsText(file);
  });

  // --- Global Employee Attendance Report Picker Event Listeners ---
  document.getElementById('btn-global-emp-report')?.addEventListener('click', () => {
    document.getElementById('form-global-emp-report').reset();
    const gMonth = document.getElementById('global-month-picker').value || currentMonthYear;
    document.getElementById('global-report-month').value = gMonth;
    document.getElementById('modal-global-emp-report-box').classList.add('active');
  });

  document.getElementById('close-global-report-modal')?.addEventListener('click', () => {
    document.getElementById('modal-global-emp-report-box').classList.remove('active');
  });

  document.getElementById('btn-cancel-global-report')?.addEventListener('click', () => {
    document.getElementById('modal-global-emp-report-box').classList.remove('active');
  });

  document.getElementById('form-global-emp-report')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const empInput = document.getElementById('global-report-emp-select').value;
    const targetMonth = document.getElementById('global-report-month').value;
    
    const empCode = empInput.split(' ')[0].trim();
    const employees = await apiGet('/api/employees');
    const matched = employees.find(emp => emp.id.toLowerCase() === empCode.toLowerCase() || emp.name.toLowerCase() === empInput.toLowerCase());
    
    if (!matched) {
      showToast("Selected employee is not valid! Select a valid employee from the list.", "error");
      return;
    }
    
    document.getElementById('modal-global-emp-report-box').classList.remove('active');
    await generateEmployeeAttendancePDF(matched.id, targetMonth);
  });

  // --- Attendance Calendar Modal Month & Year Input Change Listener ---
  document.getElementById('cal-month-picker')?.addEventListener('change', async (e) => {
    currentCalendarMonth = e.target.value;
    const [y, m] = currentCalendarMonth.split('-');
    const dateObj = new Date(parseInt(y), parseInt(m) - 1, 1);
    document.getElementById('cal-current-month').textContent = dateObj.toLocaleString('default', { month: 'long', year: 'numeric' });
    await renderCalendarGrid();
  });

  // --- Edit Day Attendance Form Submission & Button Listeners ---
  document.getElementById('form-edit-day-attendance')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const empCode = document.getElementById('edit-day-emp-code').value;
    const date = document.getElementById('edit-day-date').value;
    const isAbsent = document.getElementById('edit-day-absent').checked;
    const clockIn = document.getElementById('edit-day-in').value;
    const clockOut = document.getElementById('edit-day-out').value;
    
    const res = await apiPost('/api/attendance/edit', {
      empCode,
      date,
      absent: isAbsent,
      in: isAbsent ? "" : clockIn,
      out: isAbsent ? "" : clockOut
    });
    
    if (res && res.error) {
      showToast(res.error, "error");
    } else {
      showToast(`Punch times updated for ${date}`);
      document.getElementById('modal-edit-day-attendance').classList.remove('active');
      
      await renderCalendarGrid();
      loadDashboard();
      loadAttendancePortal();
    }
  });

  document.getElementById('close-edit-day-modal')?.addEventListener('click', () => {
    document.getElementById('modal-edit-day-attendance').classList.remove('active');
  });

  document.getElementById('btn-cancel-edit-day')?.addEventListener('click', () => {
    document.getElementById('modal-edit-day-attendance').classList.remove('active');
  });

  lucide.createIcons();
});
