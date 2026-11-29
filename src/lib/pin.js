import * as Crypto from 'expo-crypto';

// PIN do gerente (protege cardápio, configurações e cancelamentos). Fica só no aparelho, como hash.
export const hashPin = (pin) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `comanda-facil:${pin}`);

export const conferirPin = async (pin, hash) => (await hashPin(pin)) === hash;
