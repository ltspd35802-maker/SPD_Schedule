const FILES = [
  { id: 'june', url: '/june.csv' },
  { id: 'july', url: '/july.csv' },
  { id: 'august', url: '/august.csv' }
];

let allData = [];
let allColumns = [];
let currentFilter = 'all';
let searchQuery = '';
let currentStatusFilter = 'all';
let statsChart = null;
let currentModalEmployee = null;
let holidays = new Set();
let contextMenuTarget = null; // { row, colInfo }

async function fetchInitialData() {
  try {
    const savedData = localStorage.getItem('scheduleData');
    if (savedData) {
      const parsed = JSON.parse(savedData);
      allData = parsed.allData;
      allColumns = parsed.allColumns;
      holidays = new Set(parsed.holidays || []);
      
      // Rehydrate Dates
      allColumns.forEach(col => {
        if (col.type === 'Date') {
          col.date = new Date(col.date);
        }
      });
      const currentMonth = new Date().getMonth().toString();
      currentFilter = currentMonth;
      const monthSelect = document.getElementById('month-select');
      if (monthSelect) monthSelect.value = currentMonth;

      document.getElementById('loading').classList.add('hidden');
      document.getElementById('dashboard-container').classList.remove('hidden');
      renderTable();
      setTimeout(scrollToToday, 100); // Give DOM time to render
    } else {
      const fetchPromises = FILES.map(file => fetch(file.url).then(res => res.text()));
      const csvTexts = await Promise.all(fetchPromises);
      processData(csvTexts);
    }
  } catch (error) {
    console.error("Error loading CSV data:", error);
    document.getElementById('loading').innerText = "Failed to load data. Please check console.";
  }
}

function scrollToToday() {
  const today = new Date();
  const todayStr = today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  
  const headers = document.querySelectorAll('.glass-table th');
  let targetTh = null;
  headers.forEach(th => {
    if (th.innerText === todayStr) {
      targetTh = th;
    }
  });
  
  if (targetTh) {
    const container = document.getElementById('dashboard-container');
    container.scrollTo({
      left: targetTh.offsetLeft - (container.clientWidth / 2) + (targetTh.clientWidth / 2),
      behavior: 'smooth'
    });
    
    // Add temporary glow
    targetTh.style.transition = 'box-shadow 0.5s';
    targetTh.style.boxShadow = 'inset 0 0 20px rgba(6, 182, 212, 0.8)';
    setTimeout(() => {
      targetTh.style.boxShadow = 'none';
    }, 3000);
  }
}

function parseDateHeader(colName) {
  if (colName === 'Employee') return { type: 'Employee', original: colName };
  
  let dateObj = null;
  const year = 2026; 
  
  if (colName.match(/^\d{4}-\d{2}-\d{2}$/)) {
    const parts = colName.split('-');
    dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  } else if (colName.includes('/')) {
    const parts = colName.split('/');
    if (parts.length === 3) {
      dateObj = new Date(parseInt(parts[2]), parseInt(parts[0]) - 1, parseInt(parts[1]));
    } else {
      const month = parseInt(parts[0], 10) - 1;
      const day = parseInt(parts[1], 10);
      dateObj = new Date(year, month, day);
    }
  } else if (colName.includes('-')) {
    const parts = colName.split('-');
    const day = parseInt(parts[0], 10);
    const monthStr = parts[1].toLowerCase();
    const monthMap = { 'jan':0, 'feb':1, 'mar':2, 'apr':3, 'may':4, 'jun':5, 'jul':6, 'aug':7, 'sep':8, 'oct':9, 'nov':10, 'dec':11 };
    const month = monthMap[monthStr] !== undefined ? monthMap[monthStr] : 0;
    dateObj = new Date(year, month, day);
  }
  
  if (dateObj && !isNaN(dateObj)) {
    const display = dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const isWeekend = (dateObj.getDay() === 0 || dateObj.getDay() === 6);
    return { type: 'Date', original: colName, date: dateObj, display: display, isWeekend };
  }
  
  return { type: 'Unknown', original: colName, display: colName };
}

function processData(csvTexts) {
  const parsedData = csvTexts.map(csv => Papa.parse(csv, { header: true, skipEmptyLines: true }));
  
  const employeeMap = new Map();
  const columnsSet = new Set(allColumns.map(c => c.original));
  columnsSet.add('Employee');
  
  allData.forEach(row => {
    employeeMap.set(row.Employee, { ...row });
  });
  
  parsedData.forEach((result) => {
    result.data.forEach(row => {
      let emp = row['Employee'];
      if (!emp) return;
      emp = emp.trim();
      
      if (!employeeMap.has(emp)) {
        employeeMap.set(emp, { Employee: emp });
      }
      
      const empRecord = employeeMap.get(emp);
      Object.keys(row).forEach(key => {
        if (key && key !== 'Employee' && key.trim() !== '') {
          const cleanKey = key.trim();
          columnsSet.add(cleanKey);
          if (row[key] !== undefined && row[key] !== null) {
            empRecord[cleanKey] = row[key];
          }
        }
      });
    });
  });
  
  allData = Array.from(employeeMap.values());
  
  const parsedCols = Array.from(columnsSet).map(parseDateHeader);
  parsedCols.sort((a, b) => {
    if (a.type === 'Employee') return -1;
    if (b.type === 'Employee') return 1;
    if (a.type === 'Date' && b.type === 'Date') return a.date - b.date;
    return 0;
  });
  
  allColumns = parsedCols;
  saveData();
  
  const currentMonth = new Date().getMonth().toString();
  currentFilter = currentMonth;
  const monthSelect = document.getElementById('month-select');
  if (monthSelect) monthSelect.value = currentMonth;
  
  document.getElementById('loading').classList.add('hidden');
  document.getElementById('dashboard-container').classList.remove('hidden');
  
  renderTable();
  setTimeout(scrollToToday, 100);
}

function saveData() {
  localStorage.setItem('scheduleData', JSON.stringify({ 
    allData, 
    allColumns,
    holidays: Array.from(holidays)
  }));
}

function clearData() {
  allData = [];
  allColumns = [];
  holidays.clear();
  currentFilter = 'all';
  searchQuery = '';
  currentStatusFilter = 'all';
  document.getElementById('month-select').value = 'all';
  document.getElementById('status-filter').value = 'all';
  document.getElementById('employee-search').value = '';
  document.getElementById('file-upload').value = '';
  localStorage.removeItem('scheduleData');
  renderTable();
}

function highlightColumn(index) {
  const cells = document.querySelectorAll('.glass-table td, .glass-table th');
  cells.forEach(cell => {
    if (index !== -1 && cell.dataset.colIndex == index) {
      cell.classList.add('col-hover');
    } else {
      cell.classList.remove('col-hover');
    }
  });
}

function openModal(employeeRecord) {
  currentModalEmployee = employeeRecord;
  let workingCount = 0;
  let ptoCount = 0;
  let rdoCount = 0;
  let offCount = 0;

  allColumns.forEach(colInfo => {
    if (colInfo.type === 'Employee') return;
    const val = employeeRecord[colInfo.original] || '';
    const cleanVal = val.toString().trim().toUpperCase();
    if (cleanVal === 'OFF') offCount++;
    else if (cleanVal === 'PTO') ptoCount++;
    else if (cleanVal === 'RDO') rdoCount++;
    else workingCount++; // Blanks are Working/ON
  });

  document.getElementById('modal-emp-name').innerText = employeeRecord.Employee;
  document.getElementById('modal-working').innerText = workingCount;
  document.getElementById('modal-pto').innerText = ptoCount;
  document.getElementById('modal-rdo').innerText = rdoCount;
  document.getElementById('modal-off').innerText = offCount;

  document.getElementById('employee-modal').classList.remove('hidden');
}

function bulkFillOn() {
  if (!currentModalEmployee) return;
  
  allColumns.forEach(colInfo => {
    if (colInfo.type === 'Employee') return;
    if (colInfo.type === 'Date') {
      const monthNum = colInfo.date.getMonth();
      if (currentFilter === 'all' || monthNum.toString() === currentFilter) {
        currentModalEmployee[colInfo.original] = ''; // Blank means ON
      }
    }
  });
  
  saveData();
  renderTable();
  openModal(currentModalEmployee);
}

function editCell(td, row, colInfo) {
  if (td.querySelector('select') || td.querySelector('input')) return;
  
  const currentVal = (row[colInfo.original] || '').toString().trim().toUpperCase();
  const select = document.createElement('select');
  select.className = 'edit-input';
  
  const opts = [
    { val: '', text: 'ON' },
    { val: 'OFF', text: 'OFF' },
    { val: 'PTO', text: 'PTO' },
    { val: 'RDO', text: 'RDO' }
  ];
  
  if (!['', 'OFF', 'PTO', 'RDO'].includes(currentVal)) {
    opts.push({ val: currentVal, text: currentVal });
  }
  
  opts.forEach(o => {
    const opt = document.createElement('option');
    opt.value = o.val;
    opt.innerText = o.text;
    if (currentVal === o.val) opt.selected = true;
    select.appendChild(opt);
  });
  
  td.innerHTML = '';
  td.appendChild(select);
  select.focus();
  
  const saveValue = () => {
    row[colInfo.original] = select.value;
    saveData();
    renderTable(); 
  };
  
  select.addEventListener('blur', saveValue);
  select.addEventListener('change', saveValue);
}

function toggleHoliday(colInfo) {
  const id = colInfo.original;
  if (holidays.has(id)) {
    holidays.delete(id);
  } else {
    holidays.add(id);
  }
  saveData();
  renderTable();
}

function updateChart(working, pto, rdo, off) {
  const ctx = document.getElementById('statsChart').getContext('2d');
  
  const data = {
    labels: ['Working', 'PTO', 'RDO', 'Off'],
    datasets: [{
      data: [working, pto, rdo, off],
      backgroundColor: ['#06b6d4', '#eab308', '#a855f7', '#ef4444'], // Cyans for Cyber-Frost
      borderWidth: 0
    }]
  };
  
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '75%',
    plugins: {
      legend: { display: false }
    },
    animation: { animateScale: true }
  };

  if (statsChart) {
    statsChart.data = data;
    statsChart.update();
  } else {
    statsChart = new Chart(ctx, {
      type: 'doughnut',
      data: data,
      options: options
    });
  }
}

function renderTable() {
  const theadRow = document.getElementById('table-head-row');
  const tbody = document.getElementById('table-body');
  
  theadRow.innerHTML = '';
  tbody.innerHTML = '';
  
  const visibleColumns = allColumns.filter(colInfo => {
    if (currentFilter === 'all') return true;
    if (colInfo.type === 'Employee') return true;
    if (colInfo.type === 'Date') {
      const monthNum = colInfo.date.getMonth();
      return monthNum.toString() === currentFilter;
    }
    return false;
  });
  
  visibleColumns.forEach((colInfo, index) => {
    const th = document.createElement('th');
    th.innerText = colInfo.type === 'Employee' ? 'Employee' : colInfo.display;
    
    if (colInfo.isWeekend) th.classList.add('is-weekend');
    if (holidays.has(colInfo.original)) th.classList.add('is-holiday');
    
    th.dataset.colIndex = index;
    th.addEventListener('mouseenter', () => highlightColumn(index));
    th.addEventListener('mouseleave', () => highlightColumn(-1));
    
    // Toggle holiday on click for date headers
    if (colInfo.type === 'Date') {
      th.title = "Click to mark/unmark as Holiday";
      th.addEventListener('click', () => toggleHoliday(colInfo));
    }
    
    theadRow.appendChild(th);
  });
  
  let visibleData = allData.filter(row => {
    return row.Employee.toLowerCase().includes(searchQuery.toLowerCase());
  });
  
  if (currentStatusFilter !== 'all') {
    visibleData = visibleData.filter(row => {
      return visibleColumns.some(colInfo => {
        if (colInfo.type === 'Employee') return false;
        const val = (row[colInfo.original] || '').toString().trim().toUpperCase();
        if (currentStatusFilter === 'pto') return val === 'PTO';
        if (currentStatusFilter === 'off') return val === 'OFF';
        if (currentStatusFilter === 'working') return val !== 'OFF' && val !== 'PTO' && val !== 'RDO';
        return false;
      });
    });
  }
  
  let workingCount = 0;
  let ptoCount = 0;
  let rdoCount = 0;
  let offCount = 0;

  visibleData.forEach(row => {
    const tr = document.createElement('tr');
    
    visibleColumns.forEach((colInfo, index) => {
      const td = document.createElement('td');
      if (colInfo.isWeekend) td.classList.add('is-weekend');
      if (holidays.has(colInfo.original)) td.classList.add('is-holiday');
      
      const val = row[colInfo.original] || '';
      
      if (colInfo.type === 'Employee') {
        td.innerText = val;
        td.classList.add('emp-name-cell');
        td.title = "Click for full stats";
        td.addEventListener('click', () => openModal(row));
      } else {
        td.innerHTML = formatStatus(val);
        td.addEventListener('dblclick', () => editCell(td, row, colInfo));
        
        // Right click logic
        td.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          contextMenuTarget = { row, colInfo };
          const menu = document.getElementById('context-menu');
          menu.style.left = e.pageX + 'px';
          menu.style.top = e.pageY + 'px';
          menu.classList.remove('hidden');
        });
        
        td.title = "Right click for quick menu";
        
        const cleanVal = val.toString().trim().toUpperCase();
        if (cleanVal === 'OFF') offCount++;
        else if (cleanVal === 'PTO') ptoCount++;
        else if (cleanVal === 'RDO') rdoCount++;
        else workingCount++; 
      }
      
      td.dataset.colIndex = index;
      td.addEventListener('mouseenter', () => highlightColumn(index));
      td.addEventListener('mouseleave', () => highlightColumn(-1));
      
      tr.appendChild(td);
    });
    
    tbody.appendChild(tr);
  });

  document.getElementById('stat-working').innerText = workingCount;
  document.getElementById('stat-pto').innerText = ptoCount;
  document.getElementById('stat-rdo').innerText = rdoCount;
  document.getElementById('stat-off').innerText = offCount;
  
  const total = workingCount + ptoCount + rdoCount + offCount;
  document.getElementById('prog-working').style.width = total ? (workingCount / total * 100) + '%' : '0%';
  document.getElementById('prog-pto').style.width = total ? (ptoCount / total * 100) + '%' : '0%';
  document.getElementById('prog-rdo').style.width = total ? (rdoCount / total * 100) + '%' : '0%';
  document.getElementById('prog-off').style.width = total ? (offCount / total * 100) + '%' : '0%';
  
  updateChart(workingCount, ptoCount, rdoCount, offCount);
  
  if (visibleData.length > 0) {
    document.getElementById('stats-panel').classList.remove('hidden');
  } else {
    document.getElementById('stats-panel').classList.add('hidden');
  }
}

function formatStatus(value) {
  const cleanVal = (value || '').toString().trim().toUpperCase();
  
  // Return completely blank string if val is empty, as requested!
  if (cleanVal === '') return '';
  
  let className = 'status-work';
  let display = cleanVal; 
  
  if (cleanVal === 'OFF') className = 'status-off';
  else if (cleanVal === 'PTO') className = 'status-pto';
  else if (cleanVal === 'RDO') className = 'status-rdo';
  
  return `<span class="status-badge ${className}">${display}</span>`;
}

function generateMonth(monthIndex, year) {
  const numDays = new Date(year, monthIndex + 1, 0).getDate();
  const columnsSet = new Set(allColumns.map(c => c.original));
  
  for (let day = 1; day <= numDays; day++) {
    const m = String(monthIndex + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    const colName = `${year}-${m}-${d}`;
    columnsSet.add(colName);
  }
  
  const parsedCols = Array.from(columnsSet).map(parseDateHeader);
  parsedCols.sort((a, b) => {
    if (a.type === 'Employee') return -1;
    if (b.type === 'Employee') return 1;
    if (a.type === 'Date' && b.type === 'Date') return a.date - b.date;
    return 0;
  });
  
  allColumns = parsedCols;
  saveData();
  renderTable();
}

function addEmployee(name) {
  name = name.trim();
  if (!name) return;
  if (!allData.some(row => row.Employee.toLowerCase() === name.toLowerCase())) {
    allData.push({ Employee: name });
    saveData();
    renderTable();
  }
}

// Global Click for context menu
document.addEventListener('click', (e) => {
  const menu = document.getElementById('context-menu');
  if (!menu.classList.contains('hidden')) {
    menu.classList.add('hidden');
  }
});

document.querySelectorAll('.context-item').forEach(item => {
  item.addEventListener('click', (e) => {
    if (contextMenuTarget) {
      const action = e.target.dataset.action;
      const { row, colInfo } = contextMenuTarget;
      row[colInfo.original] = (action === 'ON') ? '' : action;
      saveData();
      renderTable();
    }
  });
});

document.getElementById('month-select').addEventListener('change', (e) => {
  currentFilter = e.target.value;
  renderTable();
});

document.getElementById('status-filter').addEventListener('change', (e) => {
  currentStatusFilter = e.target.value;
  renderTable();
});

document.getElementById('employee-search').addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderTable();
});

document.getElementById('close-modal').addEventListener('click', () => {
  document.getElementById('employee-modal').classList.add('hidden');
});

document.getElementById('employee-modal').addEventListener('click', (e) => {
  if (e.target.id === 'employee-modal') {
    document.getElementById('employee-modal').classList.add('hidden');
  }
});

document.getElementById('bulk-fill-on-btn').addEventListener('click', bulkFillOn);

document.getElementById('remove-emp-btn').addEventListener('click', () => {
  if (!currentModalEmployee) return;
  if (confirm(`Are you sure you want to remove ${currentModalEmployee.Employee}?`)) {
    allData = allData.filter(row => row.Employee !== currentModalEmployee.Employee);
    saveData();
    document.getElementById('employee-modal').classList.add('hidden');
    renderTable();
  }
});

document.getElementById('add-emp-btn').addEventListener('click', () => {
  document.getElementById('add-emp-modal').classList.remove('hidden');
  document.getElementById('new-emp-name').focus();
});

document.getElementById('close-add-emp').addEventListener('click', () => {
  document.getElementById('add-emp-modal').classList.add('hidden');
});

document.getElementById('save-new-emp').addEventListener('click', () => {
  const name = document.getElementById('new-emp-name').value;
  addEmployee(name);
  document.getElementById('new-emp-name').value = '';
  document.getElementById('add-emp-modal').classList.add('hidden');
});

document.getElementById('gen-month-btn').addEventListener('click', () => {
  document.getElementById('gen-month-modal').classList.remove('hidden');
});

document.getElementById('close-gen-month').addEventListener('click', () => {
  document.getElementById('gen-month-modal').classList.add('hidden');
});

document.getElementById('save-gen-month').addEventListener('click', () => {
  const m = parseInt(document.getElementById('gen-month-select').value, 10);
  const y = parseInt(document.getElementById('gen-year-input').value, 10);
  generateMonth(m, y);
  document.getElementById('gen-month-modal').classList.add('hidden');
});

document.getElementById('theme-toggle').addEventListener('click', () => {
  document.body.classList.toggle('light-theme');
  const isLight = document.body.classList.contains('light-theme');
  document.getElementById('theme-toggle').innerText = isLight ? 'Toggle Dark Mode' : 'Toggle Light Mode';
});

fetchInitialData();

document.getElementById('clear-btn').addEventListener('click', clearData);

document.getElementById('upload-btn').addEventListener('click', () => {
  document.getElementById('file-upload').click();
});

document.getElementById('file-upload').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  if (files.length === 0) return;
  
  document.getElementById('loading').innerText = 'Processing uploaded schedules...';
  document.getElementById('loading').classList.remove('hidden');
  
  try {
    const promises = files.map(file => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = e => reject(e);
        reader.readAsText(file);
      });
    });
    
    const csvTexts = await Promise.all(promises);
    processData(csvTexts);
  } catch (error) {
    console.error("Error reading uploaded files:", error);
    document.getElementById('loading').innerText = "Failed to process files.";
  }
});

document.getElementById('export-btn').addEventListener('click', () => {
  const visibleColumns = allColumns.filter(colInfo => {
    if (currentFilter === 'all') return true;
    if (colInfo.type === 'Employee') return true;
    if (colInfo.type === 'Date') {
      const monthNum = colInfo.date.getMonth();
      return monthNum.toString() === currentFilter;
    }
    return false;
  });
  
  const visibleData = allData.filter(row => {
    return row.Employee.toLowerCase().includes(searchQuery.toLowerCase());
  });
  
  let csvContent = visibleColumns.map(col => col.original).join(',') + '\n';
  
  visibleData.forEach(row => {
    const rowContent = visibleColumns.map(colInfo => {
      let val = row[colInfo.original] || '';
      val = val.toString().replace(/"/g, '""');
      if (val.includes(',') || val.includes('\n')) {
        val = `"${val}"`;
      }
      return val;
    }).join(',');
    csvContent += rowContent + '\n';
  });
  
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `schedule_export_${currentFilter}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
});
