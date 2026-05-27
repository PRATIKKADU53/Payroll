const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const DB_FILE = process.pkg 
  ? path.join(path.dirname(process.execPath), 'db.json') 
  : path.join(__dirname, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// Initialize database with default seed data
function getInitialData() {
  const employees = [
    
  ];

  // Helper to generate attendance logs for May 2026
  const attendance = [];
  const startDay = 1;
  const endDay = 26; // up to current date
  const year = 2026;
  const month = 4; // May
  
  for (let d = startDay; d <= endDay; d++) {
    const dateStr = `2026-05-${d.toString().padStart(2, '0')}`;
    const dateObj = new Date(year, month, d);
    const dayOfWeek = dateObj.getDay(); // 4 = Thursday
    
    // Thursdays are weekly off
    if (dayOfWeek === 4) continue;
    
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
      
      let lateMins = Math.max(0, inMins - 540); // 09:00 AM is 540 mins
      let earlyMins = Math.max(0, 1050 - outMins); // 05:30 PM is 1050 mins
      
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
      const shiftHours = 8.5; // 09:00 to 17:30 = 8.5 hours
      if (duration > shiftHours + 0.5) {
        overtime = Math.round((duration - shiftHours) * 10) / 10;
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

// Ensure database file exists
if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(DB_FILE, JSON.stringify(getInitialData(), null, 2), 'utf8');
} else {
  // Add dynamic migrations to preserve type column in existing local db.json if loaded
  try {
    const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    let modified = false;
    data.employees.forEach(emp => {
      if (!emp.salary.type) {
        emp.salary.type = "Fixed";
        emp.salary.hourlyRate = emp.salary.hourlyRate || Math.round(emp.salary.basic / (26 * 8));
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
    if (!data.settings) {
      data.settings = getInitialData().settings;
      modified = true;
    }
    if (!data.settings.company) {
      data.settings.company = getInitialData().settings.company;
      modified = true;
    }
    if (data.settings.company.gst === undefined) {
      data.settings.company.gst = "";
      modified = true;
    }
    if (data.settings.rules && data.settings.rules.workEnd !== "17:30") {
      data.settings.rules.workEnd = "17:30";
      modified = true;
    }
    if (modified) {
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
    }
  } catch (err) {}
}

// Database helper utilities
function readDB() {
  try {
    const data = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading database:", err);
    return getInitialData();
  }
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error("Error writing database:", err);
    return false;
  }
}

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// HTTP Server
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // --- API ROUTER ---
  if (pathname.startsWith('/api')) {
    res.setHeader('Content-Type', 'application/json');

    if (pathname === '/api/db' && req.method === 'GET') {
      const db = readDB();
      res.writeHead(200);
      res.end(JSON.stringify(db));
      return;
    }

    if (pathname === '/api/db/restore' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try {
          const restored = JSON.parse(body);
          if (restored.employees && restored.attendance && restored.loans && restored.settings) {
            writeDB(restored);
            res.writeHead(200);
            res.end(JSON.stringify({ success: true, message: "Database restored successfully!" }));
          } else {
            res.writeHead(400);
            res.end(JSON.stringify({ error: "Invalid backup structure" }));
          }
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: "Invalid JSON format" }));
        }
      });
      return;
    }

    // --- EMPLOYEES CRUD ---
    if (pathname === '/api/employees') {
      const db = readDB();
      if (req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify(db.employees));
      } else if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          const newEmp = JSON.parse(body);
          if (db.employees.some(e => e.id === newEmp.id)) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: "Employee Code already exists!" }));
            return;
          }
          newEmp.avatar = newEmp.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
          db.employees.push(newEmp);
          writeDB(db);
          res.writeHead(201);
          res.end(JSON.stringify(newEmp));
        });
      }
      return;
    }

    if (pathname.startsWith('/api/employees/')) {
      const empId = pathname.split('/').pop();
      const db = readDB();
      const empIdx = db.employees.findIndex(e => e.id === empId);

      if (empIdx === -1) {
        res.writeHead(404);
        res.end(JSON.stringify({ error: "Employee not found" }));
        return;
      }

      if (req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify(db.employees[empIdx]));
      } else if (req.method === 'PUT') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          const updatedEmp = JSON.parse(body);
          db.employees[empIdx] = { ...db.employees[empIdx], ...updatedEmp };
          writeDB(db);
          res.writeHead(200);
          res.end(JSON.stringify(db.employees[empIdx]));
        });
      } else if (req.method === 'DELETE') {
        db.employees.splice(empIdx, 1);
        db.attendance = db.attendance.filter(a => a.empCode !== empId);
        db.loans = db.loans.filter(l => l.empCode !== empId);
        writeDB(db);
        res.writeHead(200);
        res.end(JSON.stringify({ success: true, message: "Employee deleted successfully!" }));
      }
      return;
    }

    // --- ATTENDANCE API ---
    if (pathname === '/api/attendance') {
      const db = readDB();
      if (req.method === 'GET') {
        // Support optional filtering by employee code and month (YYYY-MM)
        const urlObj = new URL(req.url, `http://${req.headers.host}`);
        const params = urlObj.searchParams;
        const empCode = params.get('empCode');
        const month = params.get('month');
        let attendance = db.attendance;
        if (empCode) {
          attendance = attendance.filter(a => a.empCode === empCode);
        }
        if (month) {
          attendance = attendance.filter(a => a.date.startsWith(month));
        }
        res.writeHead(200);
        res.end(JSON.stringify(attendance));
      } else if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          const punch = JSON.parse(body);
          const emp = db.employees.find(e => e.id === punch.empCode);
          if (!emp) {
            res.writeHead(404);
            res.end(JSON.stringify({ error: "Employee code not found." }));
            return;
          }

          let log = db.attendance.find(a => a.empCode === punch.empCode && a.date === punch.date);
          if (!log) {
            log = {
              empCode: punch.empCode,
              date: punch.date,
              punches: [],
              in: "",
              out: "",
              status: "Absent",
              duration: 0,
              overtime: 0,
              deductions: 0
            };
            db.attendance.push(log);
          }

          if (log.punches.length > 0) {
            const lastTimeStr = log.punches[log.punches.length - 1];
            const [lh, lm, ls] = lastTimeStr.split(':').map(Number);
            const [ch, cm, cs] = punch.time.split(':').map(Number);
            const lastSecs = lh * 3600 + lm * 60 + (ls || 0);
            const currSecs = ch * 3600 + cm * 60 + (cs || 0);

            if (Math.abs(currSecs - lastSecs) < 120) {
              res.writeHead(200);
              res.end(JSON.stringify({ success: false, message: "Consecutive punch within 2 minutes ignored." }));
              return;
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

          const [schH, schM] = db.settings.rules.workStart.split(':').map(Number);
          const [endH, endM] = db.settings.rules.workEnd.split(':').map(Number);
          const grace = db.settings.rules.gracePeriod;
          const lateLimit = db.settings.rules.latePenaltyMin;
          const earlyLimit = db.settings.rules.earlyPenaltyMin;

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
          const shiftMins = endMins - schMins;
          const shiftHours = shiftMins / 60;
          if (duration > shiftHours + 0.5) {
            log.overtime = Math.round((duration - shiftHours) * 10) / 10;
          }

          if (duration > 0 && duration < 5) {
            log.status = "Half-Day";
          } else if (duration >= 5) {
            log.status = lateMins > grace ? "Late" : "Present";
          } else {
            log.status = "Present";
          }

          writeDB(db);
          res.writeHead(200);
          res.end(JSON.stringify(log));
        });
      }
      return;
    }

    // POST /api/attendance/edit
    if (pathname === '/api/attendance/edit' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try {
          const punch = JSON.parse(body);
          const db = readDB();
          const emp = db.employees.find(e => e.id === punch.empCode);
          if (!emp) {
            res.writeHead(404);
            res.end(JSON.stringify({ error: "Employee code not found." }));
            return;
          }

          let logIdx = db.attendance.findIndex(a => a.empCode === punch.empCode && a.date === punch.date);
          
          if (punch.absent || !punch.in) {
            if (logIdx !== -1) {
              db.attendance.splice(logIdx, 1);
            }
            writeDB(db);
            res.writeHead(200);
            res.end(JSON.stringify({ empCode: punch.empCode, date: punch.date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 }));
            return;
          }

          let log = db.attendance.find(a => a.empCode === punch.empCode && a.date === punch.date);
          if (!log) {
            log = {
              empCode: punch.empCode,
              date: punch.date,
              punches: [],
              in: "",
              out: "",
              status: "Absent",
              duration: 0,
              overtime: 0,
              deductions: 0
            };
            db.attendance.push(log);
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

          const [schH, schM] = db.settings.rules.workStart.split(':').map(Number);
          const [endH, endM] = db.settings.rules.workEnd.split(':').map(Number);
          const grace = db.settings.rules.gracePeriod;
          const lateLimit = db.settings.rules.latePenaltyMin;
          const earlyLimit = db.settings.rules.earlyPenaltyMin;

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
          const shiftMins2 = endMins - schMins;
          const shiftHours2 = shiftMins2 / 60;
          if (duration > shiftHours2 + 0.5) {
            log.overtime = Math.round((duration - shiftHours2) * 10) / 10;
          }

          if (duration > 0 && duration < 5) {
            log.status = "Half-Day";
          } else if (duration >= 5) {
            log.status = lateMins > grace ? "Late" : "Present";
          } else {
            log.status = "Absent";
          }

          writeDB(db);
          res.writeHead(200);
          res.end(JSON.stringify(log));
        } catch (err) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: "Invalid request payload" }));
        }
      });
      return;
    }

    // POST /api/attendance/bulk
    if (pathname === '/api/attendance/bulk' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try {
          const payload = JSON.parse(body);
          const db = readDB();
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
              let matchedEmp = db.employees.find(e => e.id.toLowerCase() === empCodeRaw.toLowerCase());

              // If not matched, and raw code is a number, try padding or matching numeric suffix
              if (!matchedEmp && /^\d+$/.test(empCodeRaw)) {
                const numVal = parseInt(empCodeRaw);
                
                // Try EMP00X style matching
                const padded = "EMP" + empCodeRaw.padStart(3, '0');
                matchedEmp = db.employees.find(e => e.id.toLowerCase() === padded.toLowerCase());

                // Try matching suffix, e.g. "EMP001" ends with "1"
                if (!matchedEmp) {
                  matchedEmp = db.employees.find(e => {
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

              let log = db.attendance.find(a => a.empCode === empCode && a.date === date);
              if (!log) {
                log = { empCode, date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
                db.attendance.push(log);
              }

              log.punches = filteredTimes;
              log.in = earliest;
              log.out = latest;

              const emp = db.employees.find(e => e.id === empCode);
              const [inH, inM] = earliest.split(':').map(Number);
              let duration = 0;
              if (latest) {
                const [outH, outM] = latest.split(':').map(Number);
                duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
              }
              log.duration = Math.round(duration * 100) / 100;

              const [schH, schM] = db.settings.rules.workStart.split(':').map(Number);
              const [endH, endM] = db.settings.rules.workEnd.split(':').map(Number);
              const grace = db.settings.rules.gracePeriod;
              const lateLimit = db.settings.rules.latePenaltyMin;
              const earlyLimit = db.settings.rules.earlyPenaltyMin;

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
              const shiftMinsD = endMins - schMins;
              const shiftHoursD = shiftMinsD / 60;
              if (duration > shiftHoursD + 0.5) {
                log.overtime = Math.round((duration - shiftHoursD) * 10) / 10;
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

              if (!db.employees.some(e => e.id === empCode)) {
                skippedCount++;
                return;
              }

              let log = db.attendance.find(a => a.empCode === empCode && a.date === date);
              if (!log) {
                log = { empCode, date, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
                db.attendance.push(log);
              }

              log.punches = [inTime];
              if (outTime) log.punches.push(outTime);
              log.in = inTime;
              log.out = outTime;

              const emp = db.employees.find(e => e.id === empCode);
              const [inH, inM] = inTime.split(':').map(Number);
              let duration = 0;
              if (outTime) {
                const [outH, outM] = outTime.split(':').map(Number);
                duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
              }
              log.duration = Math.round(duration * 100) / 100;

              const [schH, schM] = db.settings.rules.workStart.split(':').map(Number);
              const [endH, endM] = db.settings.rules.workEnd.split(':').map(Number);
              const grace = db.settings.rules.gracePeriod;
              const lateLimit = db.settings.rules.latePenaltyMin;
              const earlyLimit = db.settings.rules.earlyPenaltyMin;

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
              const shiftMinsC = endMins - schMins;
              const shiftHoursC = shiftMinsC / 60;
              if (duration > shiftHoursC + 0.5) {
                log.overtime = Math.round((duration - shiftHoursC) * 10) / 10;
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
                  let matchedEmp = db.employees.find(e => e.id.toLowerCase() === rawId.toLowerCase());
                  if (!matchedEmp && /^\d+$/.test(rawId)) {
                    const numVal = parseInt(rawId);
                    const padded = "EMP" + rawId.padStart(3, '0');
                    matchedEmp = db.employees.find(e => e.id.toLowerCase() === padded.toLowerCase());
                    if (!matchedEmp) {
                      matchedEmp = db.employees.find(e => {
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

                  if (!db.employees.some(e => e.id === empCode)) {
                    skippedCount++;
                    continue;
                  }

                  const key = `${empCode}_${dateStr}`;
                  let log = db.attendance.find(a => a.empCode === empCode && a.date === dateStr);
                  if (!log) {
                    log = { empCode, date: dateStr, punches: [], in: "", out: "", status: "Absent", duration: 0, overtime: 0, deductions: 0 };
                    db.attendance.push(log);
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

                  const empObj = db.employees.find(e => e.id === empCode);
                  const [inH, inM] = log.in.split(':').map(Number);
                  let duration = 0;
                  if (log.out) {
                    const [outH, outM] = log.out.split(':').map(Number);
                    duration = (outH * 60 + outM - (inH * 60 + inM)) / 60;
                  }
                  log.duration = Math.round(duration * 100) / 100;

                  const [schH, schM] = db.settings.rules.workStart.split(':').map(Number);
                  const [endH, endM] = db.settings.rules.workEnd.split(':').map(Number);
                  const grace = db.settings.rules.gracePeriod;
                  const lateLimit = db.settings.rules.latePenaltyMin;
                  const earlyLimit = db.settings.rules.earlyPenaltyMin;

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
                  const shiftMinsE = endMins - schMins;
                  const shiftHoursE = shiftMinsE / 60;
                  if (duration > shiftHoursE + 0.5) {
                    log.overtime = Math.round((duration - shiftHoursE) * 10) / 10;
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

          writeDB(db);
          res.writeHead(200);
          res.end(JSON.stringify({ success: true, parsedCount, skippedCount }));
        } catch (e) {
          console.error("Bulk import error:", e);
          res.writeHead(400);
          res.end(JSON.stringify({ error: "Failed to parse files log data" }));
        }
      });
      return;
    }

    // --- LOANS ADJUST API ---
    if (pathname === '/api/loans/adjust' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try {
          const adj = JSON.parse(body);
          const db = readDB();
          const loanIdx = db.loans.findIndex(l => l.id === adj.id);
          if (loanIdx === -1) {
            res.writeHead(404);
            res.end(JSON.stringify({ error: "Loan not found" }));
            return;
          }
          const loan = db.loans[loanIdx];
          
          const dateStr = new Date().toISOString().split('T')[0];
          const action = adj.action;
          const changeVal = parseInt(adj.amount) || 0;
          const reason = adj.reason || "Manual adjustment";

          if (!loan.adjustments) loan.adjustments = [];
          
          const currentOutstanding = loan.amount - loan.repaid;

          if (action === "increase_principal") {
            loan.amount += changeVal;
            loan.adjustments.push({
              date: dateStr,
              action: "Increase Principal",
              change: changeVal,
              newAmount: loan.amount,
              newEmi: loan.emi,
              reason: reason
            });
          } else if (action === "decrease_principal") {
            const actualDecrease = Math.min(changeVal, currentOutstanding);
            loan.amount -= actualDecrease;
            loan.adjustments.push({
              date: dateStr,
              action: "Decrease Principal",
              change: -actualDecrease,
              newAmount: loan.amount,
              newEmi: loan.emi,
              reason: reason
            });
          } else if (action === "increase_emi") {
            loan.emi += changeVal;
            loan.adjustments.push({
              date: dateStr,
              action: "Increase EMI",
              change: changeVal,
              newAmount: loan.amount,
              newEmi: loan.emi,
              reason: reason
            });
          } else if (action === "decrease_emi") {
            const actualDecrease = Math.min(changeVal, loan.emi);
            loan.emi -= actualDecrease;
            loan.adjustments.push({
              date: dateStr,
              action: "Decrease EMI",
              change: -actualDecrease,
              newAmount: loan.amount,
              newEmi: loan.emi,
              reason: reason
            });
          } else if (action === "cancel_loan") {
            const writeoff = currentOutstanding;
            loan.amount = loan.repaid;
            loan.emi = 0;
            loan.adjustments.push({
              date: dateStr,
              action: "Cancel Loan",
              change: -writeoff,
              newAmount: loan.amount,
              newEmi: 0,
              reason: reason
            });
          }

          writeDB(db);
          res.writeHead(200);
          res.end(JSON.stringify(loan));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: "Invalid adjustment request" }));
        }
      });
      return;
    }

    // --- LOANS API ---
    if (pathname === '/api/loans') {
      const db = readDB();
      if (req.method === 'GET') {
        res.writeHead(200);
        res.end(JSON.stringify(db.loans));
      } else if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          const newLoan = JSON.parse(body);
          newLoan.id = "LOAN" + Math.floor(100 + Math.random() * 900);
          newLoan.repaid = 0;
          newLoan.payments = [];
          db.loans.push(newLoan);
          writeDB(db);
          res.writeHead(201);
          res.end(JSON.stringify(newLoan));
        });
      }
      return;
    }

    if (pathname.startsWith('/api/loans/')) {
      const loanId = pathname.split('/').pop();
      const db = readDB();
      const loanIdx = db.loans.findIndex(l => l.id === loanId);

      if (loanIdx === -1) {
        res.writeHead(404);
        res.end(JSON.stringify({ error: "Advance loan record not found" }));
        return;
      }

      if (req.method === 'PUT') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          try {
            const updated = JSON.parse(body);
            db.loans[loanIdx] = {
              ...db.loans[loanIdx],
              ...updated,
              amount: parseInt(updated.amount),
              emi: parseInt(updated.emi) || 0,
              tenure: parseInt(updated.tenure) || 0
            };
            writeDB(db);
            res.writeHead(200);
            res.end(JSON.stringify(db.loans[loanIdx]));
          } catch (e) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: "Invalid loan update data" }));
          }
        });
      } else if (req.method === 'DELETE') {
        db.loans.splice(loanIdx, 1);
        writeDB(db);
        res.writeHead(200);
        res.end(JSON.stringify({ success: true, message: "Advance loan deleted successfully" }));
      }
      return;
    }

    // --- PAYROLL CALCULATION API ---
    if (pathname === '/api/payroll') {
      const db = readDB();
      res.writeHead(200);
      res.end(JSON.stringify(db.payrolls || []));
      return;
    }

    if (pathname === '/api/payroll/calculate' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        const payload = JSON.parse(body);
        const targetMonth = payload.month; 
        const db = readDB();

        const results = [];

        db.employees.forEach(emp => {
          const empLogs = db.attendance.filter(a => a.empCode === emp.id && a.date.startsWith(targetMonth));
          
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

          // Financial elements based on type (Hourly vs Fixed Monthly)
          let basic = 0;
          let hra = 0;
          let allowances = emp.salary.allowances || 0;
          let otPay = 0;
          let hourlyWage = 0;

          if (emp.salary.type === "Hourly") {
            // Hourly wage logic: basic is strictly actual hours worked * hourlyRate
            // We subtract OT hours from regular worked hours to avoid double paying at standard rate
            const regularHours = Math.max(0, totalWorkedHours - totalOTHours);
            basic = Math.round(regularHours * emp.salary.hourlyRate * 100) / 100;
            hra = 0; // Hourly rate employees are typically exempt from fixed HRA
            
            // Overtime Pay (1x)
            otPay = totalOTHours * emp.salary.hourlyRate * 1.0;
            hourlyWage = emp.salary.hourlyRate;
          } else {
            // Fixed base salary logic — pro-rate by days worked
            const proRatio = Math.min(totalDaysWorked / 26, 1);
            basic = Math.round(emp.salary.basic * proRatio * 100) / 100;
            hra = Math.round(emp.salary.hra * proRatio * 100) / 100;
            
            // Overtime Pay (1x)
            otPay = totalOTHours * emp.salary.otRate * 1.0;
            hourlyWage = emp.salary.basic / (26 * 8);
          }

          // Attendance Bonus is manual (defaults to 0, overridden by client)
          let attendanceBonus = 0;

          // Monthly Bonus (configurable per employee)
          let monthlyBonus = emp.salary.monthlyBonus || 0;

          const grossEarnings = basic + hra + allowances + otPay + attendanceBonus + monthlyBonus;

          // --- COMPLIANCE DEDUCTIONS ---
          // 1. PF (Employee: 12% on basic capped at 15,000; Employer: 13.61% on basic capped at 15,000)
          let pfEmployee = 0;
          let pfEmployer = 0;
          if (emp.compliance && emp.compliance.pf) {
            // For hourly, PF calculates on their compiled basic up to 15,000
            const pfBasis = Math.min(basic, 15000);
            pfEmployee = Math.round(pfBasis * 0.12 * 100) / 100;
            pfEmployer = Math.round(pfBasis * 0.1361 * 100) / 100;
          }

          // 2. ESI (Employee: 0.75%, Employer: 3.25% if gross <= 21000)
          let esiEmployee = 0;
          let esiEmployer = 0;
          if (emp.compliance && emp.compliance.esi && grossEarnings <= 21000) {
            esiEmployee = Math.round(grossEarnings * 0.0075 * 100) / 100;
            esiEmployer = Math.round(grossEarnings * 0.0325 * 100) / 100;
          }

          // 3. Professional Tax (PT)
          let pt = 0;
          const ptState = emp.compliance ? emp.compliance.ptState : "None";
          if (ptState === "MH") {
            pt = grossEarnings <= 7500 ? 0 : (grossEarnings <= 10000 ? 175 : 200);
            if (targetMonth.endsWith("-02") && pt === 200) pt = 250;
          } else if (ptState === "KA") {
            pt = grossEarnings <= 25000 ? 0 : 200;
          } else if (["WB", "TN", "AP", "GJ"].includes(ptState)) {
            pt = grossEarnings <= 10000 ? 0 : (grossEarnings <= 15000 ? 150 : 200);
          }

          // 4. Advances EMI
          let emiDeduction = 0;
          const activeLoan = db.loans.find(l => l.empCode === emp.id && (l.amount - l.repaid) > 0);
          if (activeLoan) {
            const remaining = activeLoan.amount - activeLoan.repaid;
            emiDeduction = Math.min(activeLoan.emi, remaining);
          }

          // Total Deductions
          const totalDeductions = pfEmployee + esiEmployee + pt + lateDeductions + emiDeduction;

          // Net Payable Salary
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
            monthlyBonus: monthlyBonus,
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

        res.writeHead(200);
        res.end(JSON.stringify({ month: targetMonth, records: results }));
      });
      return;
    }

    if (pathname === '/api/payroll/lock' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        const record = JSON.parse(body);
        const db = readDB();
        
        db.payrolls = (db.payrolls || []).filter(p => p.month !== record.month);
        db.payrolls.push(record);

        record.records.forEach(rec => {
          if (rec.loanId && rec.advanceEmi > 0) {
            const loan = db.loans.find(l => l.id === rec.loanId);
            if (loan) {
              const exists = loan.payments.some(p => p.month === record.month);
              if (!exists) {
                loan.repaid += rec.advanceEmi;
                loan.payments.push({
                  month: record.month,
                  amount: rec.advanceEmi,
                  date: new Date().toISOString().split('T')[0]
                });
              }
            }
          }
        });

        writeDB(db);
        res.writeHead(200);
        res.end(JSON.stringify({ success: true, message: `Payroll locked for ${record.month} successfully!` }));
      });
      return;
    }

    // --- SETTINGS API ---
    if (pathname === '/api/settings') {
      const db = readDB();
      if (req.method === 'GET') {
        try {
          const logoPath = path.join(PUBLIC_DIR, 'logo.png');
          if (fs.existsSync(logoPath)) {
            const logoBuf = fs.readFileSync(logoPath);
            db.settings.company = db.settings.company || {};
            db.settings.company.logoBase64 = `data:image/png;base64,${logoBuf.toString('base64')}`;
          }
        } catch (e) {
          console.warn("Failed to inject logoBase64:", e);
        }
        res.writeHead(200);
        res.end(JSON.stringify(db.settings));
      } else if (req.method === 'PUT') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          const updatedSettings = JSON.parse(body);
          db.settings = { ...db.settings, ...updatedSettings };
          writeDB(db);
          res.writeHead(200);
          res.end(JSON.stringify(db.settings));
        });
      }
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ error: "Endpoint not found" }));
    return;
  }

  // --- STATIC FILES SERVING ---
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || 'text/plain';

  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(500);
          res.end("Internal Server Error");
        } else {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(content);
        }
      });
      return;
    }
  } catch (e) {}

  // Fallback to index.html (SPA client-side routing support)
  const fallbackPath = path.join(PUBLIC_DIR, 'index.html');
  fs.readFile(fallbackPath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end("Internal Server Error");
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(content);
    }
  });
});

server.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`Pratik Payroll is active on port: ${PORT}`);
  console.log(`Local link: http://localhost:${PORT}`);
  console.log(`Standard flat database: ${DB_FILE}`);
  console.log(`=========================================`);

  if (process.pkg) {
    try {
      const { exec } = require('child_process');
      exec(`start http://localhost:${PORT}`);
    } catch (e) {
      console.warn("Failed to automatically open browser:", e);
    }
  }
});
