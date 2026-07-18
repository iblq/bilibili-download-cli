import { input } from '@inquirer/prompts';

export async function promptInput(defaultValue?: string): Promise<string> {
  return input({
    message: '请输入视频链接/AV号/BV号/SS号:',
    default: defaultValue || '',
  });
}
