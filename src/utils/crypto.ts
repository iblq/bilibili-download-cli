import crypto from 'node:crypto';

export function md5(input: string): string {
  return crypto.createHash('md5').update(input).digest('hex');
}

export function sha1(input: Buffer): string {
  return crypto.createHash('sha1').update(input).digest('hex');
}

export function randomHex(length: number): string {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

/**
 * RSA 加密（用于登录密码加密）
 */
export function rsaEncrypt(data: string, publicKeyPem: string): string {
  const encrypted = crypto.publicEncrypt(
    {
      key: publicKeyPem,
      padding: crypto.constants.RSA_PKCS1_PADDING,
    },
    Buffer.from(data, 'utf-8')
  );
  return encrypted.toString('base64');
}
