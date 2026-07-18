import { select, input, password } from '@inquirer/prompts';
import chalk from 'chalk';

export async function promptLoginMethod(): Promise<'qr' | 'pwd'> {
  return select({
    message: '选择登录方式:',
    choices: [
      { name: chalk.cyan('扫码登录 (推荐)'), value: 'qr' as const },
      { name: '账号密码登录', value: 'pwd' as const },
    ],
  });
}

export async function promptUsername(): Promise<string> {
  return input({ message: '用户名/手机号/邮箱:' });
}

export async function promptPassword(): Promise<string> {
  return password({ message: '密码:' });
}
