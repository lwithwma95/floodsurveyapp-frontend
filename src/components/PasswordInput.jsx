import { useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { input as inputClass } from '../styles/ui';

// Password field with a show/hide toggle — used everywhere a password is entered.
export default function PasswordInput({ className = inputClass, value, onChange, ...rest }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        className={`${className} pr-10`}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        {...rest}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <FiEyeOff /> : <FiEye />}
      </button>
    </div>
  );
}
