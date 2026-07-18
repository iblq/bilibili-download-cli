import { Command } from 'commander';
import chalk from 'chalk';
import { checkLoginStatus, generateQRCode, pollQRCode, loginByPassword, logout, refreshCookie, loadCookiesFromFile } from '../../core/bilibili/auth.js';
import { promptLoginMethod, promptUsername, promptPassword } from '../prompts/login.js';

export const loginCommand = new Command('login')
  .description('管理B站登录状态')
  .option('--qr', '二维码扫码登录')
  .option('--pwd', '账号密码登录')
  .option('--status', '查看登录状态')
  .option('--logout', '退出登录')
  .option('--refresh', '刷新Cookie')
  .action(async (options) => {
    // 加载本地Cookie
    loadCookiesFromFile();

    if (options.status) {
      const status = await checkLoginStatus();
      if (status.loggedIn) {
        console.log(chalk.green(`✓ 已登录: ${status.username} (UID: ${status.uid})`));
      } else {
        console.log(chalk.yellow('✗ 未登录'));
      }
      return;
    }

    if (options.logout) {
      await logout();
      console.log(chalk.green('已退出登录'));
      return;
    }

    if (options.refresh) {
      const success = await refreshCookie();
      if (success) {
        console.log(chalk.green('Cookie 刷新成功'));
      } else {
        console.log(chalk.red('Cookie 刷新失败，请重新登录'));
      }
      return;
    }

    // 选择登录方式
    let method: 'qr' | 'pwd' = options.pwd ? 'pwd' : (options.qr ? 'qr' : 'qr');

    // 交互式
    if (!options.qr && !options.pwd) {
      method = await promptLoginMethod();
    }

    if (method === 'qr') {
      // 二维码登录
      console.log(chalk.cyan('正在生成二维码...'));
      const { qrcodeKey, url } = await generateQRCode();

      console.log(chalk.bold('\n请使用B站APP扫描二维码'));
      console.log(chalk.gray('二维码链接:'), chalk.underline.blue(url));
      console.log('');

      // 轮询登录状态
      let loggedIn = false;
      while (!loggedIn) {
        const result = await pollQRCode(qrcodeKey);
        console.log(chalk.gray(`  ${result.message}`));

        if (result.status === 'success') {
          console.log(chalk.green('\n✓ 登录成功!'));
          loggedIn = true;
        } else if (result.status === 'expired' || result.status === 'failed') {
          console.log(chalk.red(`\n✗ ${result.message}`));
          break;
        }

        if (!loggedIn && result.status === 'pending') {
          await new Promise(r => setTimeout(r, 2000));
        }
      }
    } else {
      // 账号密码登录
      const username = await promptUsername();
      const pwd = await promptPassword();

      const result = await loginByPassword(username, pwd);
      if (result.success) {
        console.log(chalk.green(`✓ ${result.message}`));
      } else {
        console.log(chalk.red(`✗ ${result.message}`));
        console.log(chalk.gray('提示: 如果遇到验证码，建议使用扫码登录 (bili login --qr)'));
      }
    }
  });
