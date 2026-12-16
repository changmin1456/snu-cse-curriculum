import { useEffect, useRef, useState } from "react";

import { deleteAccount } from "../lib/api.js";
import { chooseRecord, EMPTY_RECORD, fromDatabaseRow, toDatabaseRow } from "../lib/record.js";
import { readOwner, writeOwner } from "../lib/storage.js";
import { supabase } from "../lib/supabase.js";

const SAVE_DELAY = 800;

/**
 * 로그인과 Supabase 저장을 맡는다.
 *
 * 로그인하면 먼저 계정의 기록을 읽고(loading), 이 기기에 다른 기록이 있으면 무엇을 쓸지 묻는다(asking).
 * 그 뒤부터(ready) 기록이 바뀔 때마다 잠시 모았다가 저장한다.
 */
export function useAccount(record, setRecord) {
  const [user, setUser] = useState(null);
  const [step, setStep] = useState("idle");
  const [cloudRecord, setCloudRecord] = useState(null);
  const [saveStatus, setSaveStatus] = useState("");

  const latestRecord = useRef(record);
  const savedRecord = useRef(null);
  const userId = user?.id ?? null;

  useEffect(() => {
    latestRecord.current = record;
  }, [record]);

  useEffect(() => {
    if (!supabase) {
      return undefined;
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) {
      setStep("idle");
      return undefined;
    }

    let isActive = true;
    const recordAtStart = latestRecord.current;
    setStep("loading");
    setSaveStatus("기록을 불러오는 중");

    readCloudRecord(userId)
      .then((cloud) => {
        if (!isActive) {
          return;
        }

        const owner = readOwner();
        const choice = chooseRecord({
          local: latestRecord.current,
          cloud,
          isOwnCopy: owner.userId === userId,
          hasUnsavedChanges:
            owner.hasUnsavedChanges || latestRecord.current !== recordAtStart,
        });

        if (choice === "ask") {
          setCloudRecord(cloud);
          setStep("asking");
          return;
        }

        startSaving(choice === "cloud" ? cloud : null);
      })
      .catch(() => {
        if (isActive) {
          setStep("failed");
          setSaveStatus("기록을 불러오지 못했습니다. 새로고침해 주세요.");
        }
      });

    return () => {
      isActive = false;
    };
  }, [userId]);

  useEffect(() => {
    if (step !== "ready" || record === savedRecord.current) {
      return undefined;
    }

    writeOwner({ userId, hasUnsavedChanges: true });
    setSaveStatus("저장 중");

    const timer = setTimeout(() => save(record), SAVE_DELAY);

    return () => clearTimeout(timer);
  }, [record, step, userId]);

  /** 계정의 기록을 받으면 화면을 바꾸고, null이면 이 기기의 기록을 계정에 올린다. */
  function startSaving(cloud) {
    savedRecord.current = cloud;

    if (cloud) {
      setRecord(cloud);
      writeOwner({ userId, hasUnsavedChanges: false });
      setSaveStatus("계정에 저장됨");
    }

    setCloudRecord(null);
    setStep("ready");
  }

  async function save(nextRecord) {
    const { error } = await supabase
      .from("student_records")
      .upsert({ ...toDatabaseRow(nextRecord, userId), updated_at: new Date().toISOString() });

    if (error) {
      setSaveStatus("저장하지 못했습니다. 이 기기에는 남아 있습니다.");
      return false;
    }

    savedRecord.current = nextRecord;

    // 저장하는 동안 또 바뀌었으면 다음 저장이 끝난 뒤에 표시한다.
    if (latestRecord.current === nextRecord) {
      writeOwner({ userId, hasUnsavedChanges: false });
      setSaveStatus("계정에 저장됨");
    }

    return true;
  }

  /** 공용 컴퓨터에 성적이 남지 않도록 로그아웃하면 이 기기의 기록을 지운다. */
  async function signOut() {
    const needsSave = step === "ready" && latestRecord.current !== savedRecord.current;

    if (needsSave && !(await save(latestRecord.current))) {
      throw new Error("아직 저장하지 못한 변경이 있어 로그아웃하지 않았습니다. 연결을 확인해 주세요.");
    }

    await leave();
  }

  async function removeAccount() {
    const { data } = await supabase.auth.getSession();

    if (!data.session) {
      throw new Error("로그인이 만료되었습니다. 다시 로그인해 주세요.");
    }

    await deleteAccount(data.session.access_token);
    await leave();
  }

  async function leave() {
    const shouldClear = step === "ready";

    setStep("idle");
    await supabase.auth.signOut({ scope: "local" });
    writeOwner({});
    setCloudRecord(null);
    setSaveStatus("");

    if (shouldClear) {
      setRecord(EMPTY_RECORD);
    }
  }

  return {
    isAvailable: supabase !== null,
    user,
    saveStatus,
    cloudRecord: step === "asking" ? cloudRecord : null,
    useCloudRecord: () => startSaving(cloudRecord),
    keepLocalRecord: () => startSaving(null),
    signOut,
    removeAccount,
  };
}

async function readCloudRecord(userId) {
  const { data, error } = await supabase
    .from("student_records")
    .select("completed, plan, settings")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? fromDatabaseRow(data) : null;
}
