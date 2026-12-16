/** 브라우저 저장소. 로그인하지 않아도 기록이 이 기기에 남는다. */

import { EMPTY_RECORD } from "./record.js";

const RECORD_KEY = "snu-cse-curriculum-2021";
const OWNER_KEY = "snu-cse-curriculum-owner";

export function readRecord() {
  return { ...EMPTY_RECORD, ...read(RECORD_KEY) };
}

export function writeRecord(record) {
  write(RECORD_KEY, record);
}

/** 이 기기의 기록이 어느 계정의 사본인지와, 아직 올리지 못한 변경이 있는지 기억한다. */
export function readOwner() {
  return { userId: null, hasUnsavedChanges: false, ...read(OWNER_KEY) };
}

export function writeOwner(owner) {
  write(OWNER_KEY, owner);
}

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {};
  } catch {
    return {};
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 공간을 쓸 수 없는 브라우저에서도 화면은 계속 동작한다.
  }
}
