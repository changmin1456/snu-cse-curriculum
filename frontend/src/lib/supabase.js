import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** 환경 변수가 없으면 null이다. 이때는 로그인 없이 이 기기에만 저장한다. */
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null;
