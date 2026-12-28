import { decodeBridgeMessage, encodeBridgeMessage } from './native-bridge';

describe('native bridge messages', () => {
  it('carries bytes inside a message through JSON and back', () => {
    const message = {
      id: '1',
      name: 'upload-file-web',
      args: { filename: 'a.csv', contents: new Uint8Array([0, 1, 254, 255]) },
    };
    const decoded = decodeBridgeMessage(encodeBridgeMessage(message)) as {
      args: { contents: Uint8Array };
    };
    expect(Array.from(decoded.args.contents)).toEqual([0, 1, 254, 255]);
  });

  it('leaves messages without bytes as plain JSON', () => {
    const message = { type: 'reply', id: '2', result: [{ amount: -1234 }] };
    const json = encodeBridgeMessage(message);
    expect(json).toBe(JSON.stringify(message));
    expect(decodeBridgeMessage(json)).toEqual(message);
  });
});
