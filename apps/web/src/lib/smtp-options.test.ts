import { createServer, type Server } from 'node:net';
import nodemailer from 'nodemailer';
import { afterEach, describe, expect, it } from 'vitest';
import { smtpOptions } from './smtp-options';

let server: Server | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
});

/** A mail server that offers no encryption, recording the commands it is sent. */
async function plainServer() {
  const commands: string[] = [];
  server = createServer((socket) => {
    socket.on('error', () => undefined);
    socket.write('220 test\r\n');
    let body = false;
    socket.on('data', (chunk) => {
      for (const line of chunk.toString().split('\r\n').filter(Boolean)) {
        if (body) {
          if (line === '.') {
            body = false;
            socket.write('250 ok\r\n');
          }
          continue;
        }
        const command = line.split(' ')[0]!.toUpperCase();
        commands.push(command);
        if (command === 'DATA') {
          body = true;
          socket.write('354 go\r\n');
        } else if (command === 'STARTTLS') socket.write('502 no\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  return { commands, port };
}

const mail = { from: 'a@example.test', to: 'b@example.test', subject: 's', text: 'code' };

describe('smtpOptions', () => {
  it('refuses anything that is not SMTP, without repeating the URL', () => {
    for (const url of [
      'sendmail:///bin/sh',
      'https://user:secret@example.test',
      'direct:',
      'nope',
    ]) {
      expect(() => smtpOptions(url)).toThrow(/^SMTP_URL/u);
      expect(() => smtpOptions(url)).not.toThrow(/secret/u);
    }
  });

  it('requires encryption except on this machine or when the URL opts out', () => {
    expect(smtpOptions('smtp://u:p@mail.example.test:587')).toMatchObject({ requireTLS: true });
    expect(smtpOptions('smtps://u:p@mail.example.test')).not.toHaveProperty('requireTLS');
    expect(smtpOptions('smtp://localhost:1025')).not.toHaveProperty('requireTLS');
    expect(smtpOptions('smtp://relay:25?requireTLS=false')).not.toHaveProperty('requireTLS');
  });

  it('sends to a local server, but not when encryption is required and missing', async () => {
    const { commands, port } = await plainServer();
    const local = smtpOptions(`smtp://127.0.0.1:${port}`);
    await nodemailer.createTransport(local).sendMail(mail);
    expect(commands).toContain('DATA');

    commands.length = 0;
    // The options a remote server gets, pointed at the test server.
    const strict = { ...local, requireTLS: true };
    await expect(nodemailer.createTransport(strict).sendMail(mail)).rejects.toThrow();
    expect(commands).not.toContain('MAIL');
  });
});
