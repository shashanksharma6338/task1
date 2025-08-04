const financialYears = [];
for (let year = 2010; year <= 2099; year++) {
    financialYears.push(`${year}-${year + 1}`);
}

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const loginContainer = document.getElementById('login-container');
    const dashboard = document.getElementById('dashboard');
    const financialYearSelect = document.getElementById('financial-year');
    const tableBody = document.getElementById('table-body');
    const searchInput = document.getElementById('search');
    const sortSelect = document.getElementById('sort');
    const importExcel = document.getElementById('import-excel');
    const alertContainer = document.getElementById('alert-container');

    financialYears.forEach(year => {
        const option = document.createElement('option');
        option.value = year;
        option.textContent = year;
        financialYearSelect.appendChild(option);
    });

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        console.log('Sending login request:', { username, password }); // Debug log

        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const result = await response.json();
            console.log('Login response:', result); // Debug log
            if (response.ok) {
                loginContainer.classList.add('hidden');
                dashboard.classList.remove('hidden');
                loadData();
            } else {
                alert(result.error || 'Invalid credentials');
            }
        } catch (error) {
            console.error('Login error:', error);
            alert('Login failed due to a server error');
        }
    });

    document.getElementById('logout').addEventListener('click', () => {
        loginContainer.classList.remove('hidden');
        dashboard.classList.add('hidden');
        loginForm.reset();
    });

    async function loadData() {
        const year = financialYearSelect.value;
        try {
            const response = await fetch(`/api/supply-orders?year=${year}`);
            const data = await response.json();
            renderTable(data);
            checkDeliveryAlerts(data);
            populateFilterDropdowns(data);
        } catch (error) {
            console.error('Error loading data:', error);
        }
    }

    function formatDate(dateStr) {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        return date.toISOString().split('T')[0]; // Returns YYYY-MM-DD
    }

    function renderTable(data) {
        tableBody.innerHTML = '';
        data.forEach((row, index) => {
            const tr = document.createElement('tr');
            tr.dataset.id = row.id;
            tr.className = 'border-b';
            tr.innerHTML = `
                <td class="p-3"><span class="serial-no">${row.serial_no}</span></td>
                <td class="p-3">${row.supply_order_no}</td>
                <td class="p-3">${row.nomenclature}</td>
                <td class="p-3">${row.quantity}</td>
                <td class="p-3">${formatDate(row.delivery_period)}</td>
                <td class="p-3">${row.supply_order_value}</td>
                <td class="p-3">${row.procurement_mode}</td>
                <td class="p-3">
                    <button onclick="editRow(${row.id}, this)" class="bg-blue-600 text-white px-3 py-1 rounded-lg hover:bg-blue-700 transition">Edit</button>
                    <button onclick="deleteRow(${row.id})" class="bg-red-600 text-white px-3 py-1 rounded-lg hover:bg-red-700 transition ml-2">Delete</button>
                </td>
                <td class="p-3 arrange-buttons">
                    <button onclick="moveRow(${row.id}, 'up')" ${index === 0 ? 'disabled' : ''} class="bg-gray-600 text-white px-3 py-1 rounded-lg hover:bg-gray-700 transition">↑</button>
                    <button onclick="moveRow(${row.id}, 'down')" ${index === data.length - 1 ? 'disabled' : ''} class="bg-gray-600 text-white px-3 py-1 rounded-lg hover:bg-gray-700 transition ml-2">↓</button>
                </td>
            `;
            tableBody.appendChild(tr);
        });
    }

    window.addRow = async () => {
        const maxSerialNo = await getMaxSerialNo();
        const newRow = {
            serial_no: maxSerialNo + 1,
            supply_order_no: '',
            nomenclature: '',
            quantity: '',
            delivery_period: '',
            supply_order_value: '',
            procurement_mode: '',
            financial_year: financialYearSelect.value
        };

        const tr = document.createElement('tr');
        tr.className = 'border-b';
        tr.innerHTML = `
            <td class="p-3"><input type="number" min="1" value="${newRow.serial_no}" class="serial-no-input p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${newRow.supply_order_no}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${newRow.nomenclature}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${newRow.quantity}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="date" value="${newRow.delivery_period}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${newRow.supply_order_value}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${newRow.procurement_mode}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3">
                <button onclick="saveRow(this, null)" class="bg-green-600 text-white px-3 py-1 rounded-lg hover:bg-green-700 transition">Save</button>
                <button onclick="cancelRow(this)" class="bg-gray-600 text-white px-3 py-1 rounded-lg hover:bg-gray-700 transition ml-2">Cancel</button>
            </td>
            <td class="p-3 arrange-buttons">
                <button disabled class="bg-gray-600 text-white px-3 py-1 rounded-lg">↑</button>
                <button disabled class="bg-gray-600 text-white px-3 py-1 rounded-lg ml-2">↓</button>
            </td>
        `;
        tableBody.insertBefore(tr, tableBody.firstChild);
    };

    window.editRow = async (id, button) => {
        const response = await fetch(`/api/supply-orders/${id}`);
        const row = await response.json();
        const tr = button.closest('tr');
        tr.innerHTML = `
            <td class="p-3"><input type="number" min="1" value="${row.serial_no}" class="serial-no-input p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${row.supply_order_no}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${row.nomenclature}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${row.quantity}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="date" value="${formatDate(row.delivery_period)}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${row.supply_order_value}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3"><input type="text" value="${row.procurement_mode}" class="p-2 border rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-500"></td>
            <td class="p-3">
                <button onclick="saveRow(this, ${id})" class="bg-green-600 text-white px-3 py-1 rounded-lg hover:bg-green-700 transition">Save</button>
                <button onclick="cancelRow(this)" class="bg-gray-600 text-white px-3 py-1 rounded-lg hover:bg-gray-700 transition ml-2">Cancel</button>
            </td>
            <td class="p-3 arrange-buttons">
                <button disabled class="bg-gray-600 text-white px-3 py-1 rounded-lg">↑</button>
                <button disabled class="bg-gray-600 text-white px-3 py-1 rounded-lg ml-2">↓</button>
            </td>
        `;
    };

    window.saveRow = async (button, id) => {
        const tr = button.closest('tr');
        const inputs = tr.querySelectorAll('input');
        const data = {
            serial_no: parseInt(inputs[0].value),
            supply_order_no: inputs[1].value,
            nomenclature: inputs[2].value,
            quantity: inputs[3].value,
            delivery_period: inputs[4].value,
            supply_order_value: inputs[5].value,
            procurement_mode: inputs[6].value,
            financial_year: financialYearSelect.value
        };

        try {
            const response = await fetch(`/api/supply-orders${id ? `/${id}` : ''}`, {
                method: id ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            if (response.ok) {
                loadData();
            } else {
                alert('Error saving row');
            }
        } catch (error) {
            console.error('Error saving row:', error);
        }
    };

    window.cancelRow = (button) => {
        loadData();
    };

    window.deleteRow = async (id) => {
        if (confirm('Are you sure you want to delete this row?')) {
            try {
                await fetch(`/api/supply-orders/${id}`, { method: 'DELETE' });
                loadData();
            } catch (error) {
                console.error('Error deleting row:', error);
            }
        }
    };

    window.moveRow = async (id, direction) => {
        try {
            await fetch(`/api/supply-orders/move/${id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ direction, financial_year: financialYearSelect.value })
            });
            loadData();
        } catch (error) {
            console.error('Error moving row:', error);
        }
    };

    async function getMaxSerialNo() {
        const response = await fetch(`/api/supply-orders/max-serial?year=${financialYearSelect.value}`);
        const data = await response.json();
        return data.maxSerialNo || 0;
    }

    searchInput.addEventListener('input', async () => {
        const term = searchInput.value.toLowerCase();
        const response = await fetch(`/api/supply-orders?year=${financialYearSelect.value}`);
        const data = await response.json();
        const filtered = data.filter(row =>
            Object.values(row).some(val => val && val.toString().toLowerCase().includes(term))
        );
        renderTable(filtered);
    });

    sortSelect.addEventListener('change', async () => {
        const sortBy = sortSelect.value;
        const response = await fetch(`/api/supply-orders?year=${financialYearSelect.value}&sort=${sortBy}`);
        const data = await response.json();
        renderTable(data);
    });

    window.toggleAdvancedFilter = () => {
        const filterDiv = document.getElementById('advanced-filter');
        filterDiv.classList.toggle('hidden');
    };

    window.applyFilter = async () => {
        const filters = {};
        document.querySelectorAll('.filter-select').forEach(select => {
            if (select.value) filters[select.name] = select.value;
        });

        const response = await fetch(`/api/supply-orders?year=${financialYearSelect.value}`);
        const data = await response.json();
        const filtered = data.filter(row => {
            return Object.entries(filters).every(([key, value]) => {
                if (!row[key]) return false;
                if (key === 'serial_no') return row[key] == value;
                return row[key].toString() === value;
            });
        });
        renderTable(filtered);
    };

    window.resetFilter = () => {
        document.querySelectorAll('.filter-select').forEach(select => select.value = '');
        loadData();
    };

    function populateFilterDropdowns(data) {
        const fields = ['serial_no', 'supply_order_no', 'nomenclature', 'quantity', 'delivery_period', 'supply_order_value', 'procurement_mode'];
        const uniqueValues = {};

        fields.forEach(field => {
            uniqueValues[field] = [...new Set(data.map(row => row[field] ? (field === 'delivery_period' ? formatDate(row[field]) : row[field].toString()) : ''))].sort();
        });

        document.querySelectorAll('.filter-select').forEach(select => {
            const field = select.name;
            select.innerHTML = `<option value="">Select ${field.replace('_', ' ')}</option>`;
            uniqueValues[field].forEach(value => {
                if (value) {
                    const option = document.createElement('option');
                    option.value = value;
                    option.textContent = value;
                    select.appendChild(option);
                }
            });
        });
    }

    financialYearSelect.addEventListener('change', loadData);

    window.exportToExcel = () => {
        const table = document.getElementById('supply-table');
        const wb = XLSX.utils.table_to_book(table);
        XLSX.writeFile(wb, `supply_orders_${financialYearSelect.value}.xlsx`);
    };

    importExcel.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = async (event) => {
            const data = new Uint8Array(event.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const json = XLSX.utils.sheet_to_json(sheet);
            try {
                await fetch('/api/supply-orders/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ data: json, financial_year: financialYearSelect.value })
                });
                loadData();
            } catch (error) {
                console.error('Error importing Excel:', error);
            }
        };
        reader.readAsArrayBuffer(file);
    });

    window.showBackups = async () => {
        const backupList = document.getElementById('backup-list');
        backupList.classList.toggle('hidden');
        if (!backupList.classList.contains('hidden')) {
            try {
                const response = await fetch('/api/backups');
                const backups = await response.json();
                const backupFiles = document.getElementById('backup-files');
                backupFiles.innerHTML = '';
                backups.forEach(file => {
                    const li = document.createElement('li');
                    li.innerHTML = `<a href="/backups/${file}" download class="text-blue-600 hover:underline">${file}</a>`;
                    backupFiles.appendChild(li);
                });
            } catch (error) {
                console.error('Error loading backups:', error);
            }
        }
    };

    function checkDeliveryAlerts(data) {
        alertContainer.innerHTML = '';
        const today = new Date();
        data.forEach(row => {
            const deliveryDate = new Date(row.delivery_period);
            const diffDays = Math.ceil((deliveryDate - today) / (1000 * 60 * 60 * 24));
            if (diffDays <= 5 && diffDays >= 0) {
                const alert = document.createElement('div');
                alert.className = 'alert';
                alert.textContent = `Alert: Supply Order ${row.supply_order_no} (${row.nomenclature}) due on ${formatDate(row.delivery_period)}`;
                alertContainer.appendChild(alert);
            }
        });
    }
});