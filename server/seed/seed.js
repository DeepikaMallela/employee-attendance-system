const dotenv = require('dotenv');
const connectDB = require('../config/db');
const User = require('../models/User');
const Attendance = require('../models/Attendance');

dotenv.config();

const run = async () => {
  try {
    await connectDB();
    await User.deleteMany();
    await Attendance.deleteMany();

    const manager = await User.create({
      name: 'Manager One',
      email: 'manager@example.com',
      password: '123456',
      role: 'manager',
      department: 'HR',
      employeeId: 'MGR001',
    });

    const emp1 = await User.create({
      name: 'Employee One',
      email: 'employee1@example.com',
      password: '123456',
      role: 'employee',
      department: 'Engineering',
      employeeId: 'EMP001',
    });

    const emp2 = await User.create({
      name: 'Employee Two',
      email: 'employee2@example.com',
      password: '123456',
      role: 'employee',
      department: 'Sales',
      employeeId: 'EMP002',
    });

    console.log('Seeded:', manager.email, emp1.email, emp2.email);
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
};

run();
