import mysql from 'mysql2/promise';

async function run() {
  const rootUrl = 'mysql://Vk8YFMWeRAjfPLW.root:BL7VCRzHL1Aq53l4@gateway01.ap-northeast-1.prod.aws.tidbcloud.com:4000/sys?ssl={"rejectUnauthorized":true}';
  try {
    const pool = mysql.createPool(rootUrl);

    // Create database `prm-db`
    console.log('Creating database `prm-db`...');
    await pool.query('CREATE DATABASE IF NOT EXISTS `prm-db`');

    // Create user `Vk8YFMWeRAjfPLW.referal`
    console.log('Creating user `Vk8YFMWeRAjfPLW.referal`...');
    await pool.query("CREATE USER IF NOT EXISTS 'Vk8YFMWeRAjfPLW.referal'@'%' IDENTIFIED BY 'Trinity@2009'");

    // Grant privileges
    console.log('Granting privileges...');
    await pool.query("GRANT ALL PRIVILEGES ON `prm-db`.* TO 'Vk8YFMWeRAjfPLW.referal'@'%'");
    await pool.query("FLUSH PRIVILEGES");

    console.log('Database and user creation step finished.');
    await pool.end();
  } catch (err) {
    console.error('Error:', err);
  }
}

run();
