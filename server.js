const express = require('express');
const mysql = require('mysql2/promise');
const bodyParser = require('body-parser');
const fs = require('fs').promises;
const path = require('path');
const XLSX = require('xlsx');
const bcrypt = require('bcryptjs');
const app = express();
const port = 3000;

app.use(bodyParser.json());
app.use(express.static('public'));
app.use('/backups', express.static('backups'));

const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: '1testdb'
});

// Hardcoded user credentials (in production, store in database)
const users = {
    mmg: '$2a$10$Z6X7Y8Z9A0B1C2D3E4F5G6H7I8J9K0L1M2N3O4P5Q6R7S8T9U0V1W' // Hashed 'MMG'
};

// Create backups folder if it doesn't exist
const backupDir = path.join(__dirname, 'backups');
fs.mkdir(backupDir, { recursive: true });

// Auto-generate backup daily
async function createBackup() {
    const date = new Date().toISOString().split('T')[0];
    const backupFile = path.join(backupDir, `backup_${date}.xlsx`);
    try {
        const [rows] = await pool.query('SELECT * FROM supply_orders');
        const formattedRows = rows.map(row => ({
            ...row,
            delivery_period: row.delivery_period ? row.delivery_period.toISOString().split('T')[0] : ''
        }));
        const worksheet = XLSX.utils.json_to_sheet(formattedRows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Supply Orders');
        await fs.writeFile(backupFile, XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' }));
        
        // Delete backups older than 10 days
        const files = await fs.readdir(backupDir);
        const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
        for (const file of files) {
            const filePath = path.join(backupDir, file);
            const stats = await fs.stat(filePath);
            if (stats.mtime < tenDaysAgo) {
                await fs.unlink(filePath);
            }
        }
    } catch (error) {
        console.error('Error creating backup:', error);
    }
}

// Schedule backup every day at midnight
setInterval(createBackup, 24 * 60 * 60 * 1000);
createBackup(); // Run immediately on startup

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    console.log('Login attempt:', { username, password }); // Debug log
    const hashedPassword = users[username];
    if (!hashedPassword) {
        console.log('User not found:', username);
        return res.status(401).json({ error: 'Invalid username' });
    }
    try {
        const isMatch = await bcrypt.compare(password, hashedPassword);
        if (isMatch) {
            console.log('Login successful for:', username);
            res.status(200).json({ message: 'Login successful' });
        } else {
            console.log('Invalid password for:', username);
            res.status(401).json({ error: 'Invalid password' });
        }
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

app.get('/api/supply-orders', async (req, res) => {
    const { year, sort = 'serial_no' } = req.query;
    try {
        const [rows] = await pool.query(
            `SELECT id, serial_no, supply_order_no, nomenclature, quantity, DATE_FORMAT(delivery_period, '%Y-%m-%d') as delivery_period, supply_order_value, procurement_mode, financial_year FROM supply_orders WHERE financial_year = ? ORDER BY ${sort}`,
            [year]
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.get('/api/supply-orders/max-serial', async (req, res) => {
    const { year } = req.query;
    try {
        const [rows] = await pool.query(
            'SELECT MAX(serial_no) as maxSerialNo FROM supply_orders WHERE financial_year = ?',
            [year]
        );
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.get('/api/supply-orders/:id', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT id, serial_no, supply_order_no, nomenclature, quantity, DATE_FORMAT(delivery_period, \'%Y-%m-%d\') as delivery_period, supply_order_value, procurement_mode, financial_year FROM supply_orders WHERE id = ?',
            [req.params.id]
        );
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.post('/api/supply-orders', async (req, res) => {
    const data = req.body;
    try {
        await pool.query(
            'INSERT INTO supply_orders (serial_no, supply_order_no, nomenclature, quantity, delivery_period, supply_order_value, procurement_mode, financial_year) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                data.serial_no,
                data.supply_order_no,
                data.nomenclature,
                data.quantity,
                data.delivery_period || null,
                data.supply_order_value,
                data.procurement_mode,
                data.financial_year
            ]
        );
        res.status(200).send();
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.put('/api/supply-orders/:id', async (req, res) => {
    const data = req.body;
    try {
        await pool.query(
            'UPDATE supply_orders SET serial_no = ?, supply_order_no = ?, nomenclature = ?, quantity = ?, delivery_period = ?, supply_order_value = ?, procurement_mode = ?, financial_year = ? WHERE id = ?',
            [
                data.serial_no,
                data.supply_order_no,
                data.nomenclature,
                data.quantity,
                data.delivery_period || null,
                data.supply_order_value,
                data.procurement_mode,
                data.financial_year,
                req.params.id
            ]
        );
        res.status(200).send();
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.delete('/api/supply-orders/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM supply_orders WHERE id = ?', [req.params.id]);
        res.status(200).send();
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.post('/api/supply-orders/import', async (req, res) => {
    const { data, financial_year } = req.body;
    try {
        for (const row of data) {
            const serialNo = await getMaxSerialNo(financial_year) + 1;
            await pool.query(
                'INSERT INTO supply_orders (serial_no, supply_order_no, nomenclature, quantity, delivery_period, supply_order_value, procurement_mode, financial_year) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    row['Serial No'] ? parseInt(row['Serial No']) : serialNo,
                    row['Supply Order No'] || '',
                    row['Nomenclature'] || '',
                    row['Quantity'] || '',
                    row['Delivery Period'] || null,
                    row['Supply Order Value'] || '',
                    row['Procurement Mode'] || '',
                    financial_year
                ]
            );
        }
        res.status(200).send();
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.post('/api/supply-orders/move/:id', async (req, res) => {
    const { id } = req.params;
    const { direction, financial_year } = req.body;
    try {
        const [rows] = await pool.query(
            'SELECT id, serial_no FROM supply_orders WHERE financial_year = ? ORDER BY serial_no',
            [financial_year]
        );
        const currentIndex = rows.findIndex(row => row.id == id);
        if (currentIndex === -1) return res.status(404).send('Row not found');

        const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
        if (targetIndex < 0 || targetIndex >= rows.length) {
            return res.status(400).send('Cannot move further');
        }

        const currentRow = rows[currentIndex];
        const targetRow = rows[targetIndex];

        await pool.query(
            'UPDATE supply_orders SET serial_no = ? WHERE id = ?',
            [targetRow.serial_no, currentRow.id]
        );
        await pool.query(
            'UPDATE supply_orders SET serial_no = ? WHERE id = ?',
            [currentRow.serial_no, targetRow.id]
        );

        res.status(200).send();
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

app.get('/api/backups', async (req, res) => {
    try {
        const files = await fs.readdir(backupDir);
        res.json(files.filter(file => file.endsWith('.xlsx')));
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

async function getMaxSerialNo(financial_year) {
    const [rows] = await pool.query(
        'SELECT MAX(serial_no) as maxSerialNo FROM supply_orders WHERE financial_year = ?',
        [financial_year]
    );
    return rows[0].maxSerialNo || 0;
}

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});