import { useState } from "react";

import { supabase } from "../lib/supabase.js";
import { Dialog } from "./Dialog.jsx";

const MIN_PASSWORD_LENGTH = 8;

const ERROR_MESSAGES = {
  invalid_credentials: "이메일이나 비밀번호가 맞지 않습니다.",
  email_not_confirmed: "메일로 받은 확인 링크를 먼저 눌러 주세요.",
  user_already_exists: "이미 가입한 이메일입니다. 로그인해 주세요.",
  weak_password: "더 긴 비밀번호를 써 주세요.",
  email_address_invalid: "사용할 수 없는 이메일 주소입니다.",
  email_address_not_authorized: "지금은 이 주소로 확인 메일을 보낼 수 없습니다.",
  over_email_send_rate_limit: "확인 메일을 너무 많이 보냈습니다. 한 시간 뒤에 다시 시도해 주세요.",
  over_request_rate_limit: "요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요.",
};

export function Account({ account }) {
  const [openDialog, setOpenDialog] = useState(null);
  const close = () => setOpenDialog(null);

  return (
    <div className="account">
      {account.user ? (
        <>
          <span className="save-status" role="status">{account.saveStatus}</span>
          <button type="button" onClick={() => setOpenDialog("account")}>내 계정</button>
        </>
      ) : (
        <button type="button" onClick={() => setOpenDialog("login")}>로그인</button>
      )}

      {openDialog === "login" && !account.user && <LoginDialog onClose={close} />}
      {openDialog === "account" && account.user && <AccountDialog account={account} onClose={close} />}
      {account.cloudRecord && <ConflictDialog account={account} />}
    </div>
  );
}

function LoginDialog({ onClose }) {
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const title = isSigningUp ? "회원가입" : "로그인";

  const submit = async (event) => {
    event.preventDefault();
    setIsSending(true);
    setMessage("");

    const { data, error } = isSigningUp
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    setIsSending(false);

    if (error) {
      setMessage(ERROR_MESSAGES[error.code] ?? "처리하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.");
      return;
    }

    if (data.session) {
      onClose();
      return;
    }

    setMessage("확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.");
  };

  return (
    <Dialog title={title} onClose={onClose}>
      <p>로그인하면 이수 과목, 성적, 수강 계획을 계정에 저장해 다른 기기에서도 이어서 볼 수 있습니다.</p>

      <form className="account-form" onSubmit={submit}>
        <label>
          이메일
          <input
            type="email"
            autoComplete="email"
            required
            autoFocus
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          비밀번호
          <input
            type="password"
            autoComplete={isSigningUp ? "new-password" : "current-password"}
            required
            minLength={isSigningUp ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {isSigningUp && <small>{MIN_PASSWORD_LENGTH}자 이상</small>}
        </label>

        {message && <p role="alert">{message}</p>}

        <button className="primary" disabled={isSending}>{title}</button>
      </form>

      <div className="actions">
        <button type="button" className="text-button" onClick={() => setIsSigningUp(!isSigningUp)}>
          {isSigningUp ? "이미 계정이 있어요" : "계정 만들기"}
        </button>
        <button type="button" onClick={onClose}>닫기</button>
      </div>
    </Dialog>
  );
}

function AccountDialog({ account, onClose }) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const run = async (action) => {
    setIsSending(true);

    try {
      await action();
      onClose();
    } catch (error) {
      setMessage(error.message);
      setIsSending(false);
    }
  };

  return (
    <Dialog title="내 계정" onClose={onClose}>
      <p>{account.user.email}</p>
      <p>로그아웃하면 이 기기의 기록은 지워지고, 계정에 저장한 기록은 남습니다.</p>
      {message && <p role="alert">{message}</p>}

      {isDeleting ? (
        <>
          <p><strong>계정과 저장한 기록을 모두 지울까요? 되돌릴 수 없습니다.</strong></p>
          <div className="actions">
            <button type="button" onClick={() => setIsDeleting(false)}>취소</button>
            <button type="button" className="danger" disabled={isSending} onClick={() => run(account.removeAccount)}>
              모두 지우기
            </button>
          </div>
        </>
      ) : (
        <div className="actions">
          <button type="button" className="text-button" onClick={() => setIsDeleting(true)}>계정 삭제</button>
          <button type="button" onClick={onClose}>닫기</button>
          <button type="button" className="primary" disabled={isSending} onClick={() => run(account.signOut)}>
            로그아웃
          </button>
        </div>
      )}
    </Dialog>
  );
}

function ConflictDialog({ account }) {
  // Esc로 닫아 기록이 지워지는 일이 없도록 반드시 하나를 고르게 한다.
  return (
    <Dialog title="어떤 기록을 쓸까요?" onClose={() => {}}>
      <p>
        계정에 이수 과목 {account.cloudRecord.completed.length}개가 저장되어 있고, 이 기기에도 다른 기록이 있습니다.
        고르지 않은 기록은 지워집니다.
      </p>

      <div className="actions">
        <button type="button" onClick={account.keepLocalRecord}>이 기기의 기록</button>
        <button type="button" className="primary" onClick={account.useCloudRecord}>계정의 기록</button>
      </div>
    </Dialog>
  );
}
