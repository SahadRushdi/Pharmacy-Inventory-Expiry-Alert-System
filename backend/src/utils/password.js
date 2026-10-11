import {
  hash as makeHash,
  verify as verifyHash,
  Algorithm,
} from "@node-rs/argon2";
export const hash = (password) =>
  makeHash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
    outputLen: 32,
  });
export const verify = (encoded, password) => verifyHash(encoded, password);
