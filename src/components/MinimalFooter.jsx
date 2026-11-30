import { useState } from "react";
import ContactModal from "./ContactModal";

export default function MinimalFooter({ session, isDark, className = "" }) {
  const [showContact, setShowContact] = useState(false);
  const darkMode = isDark !== undefined ? isDark : (typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : true);

  return (
    <>
      <div
        className={`text-center text-[12px] font-berkeley-mono transition-colors ${
          darkMode ? "text-[#62666d]" : "text-gray-500"
        } ${className}`}
      >
        Developed by{" "}
        <a
          href="https://bhanukadilshan.me/"
          target="_blank"
          rel="noopener noreferrer"
          className={`underline transition-colors ${
            darkMode ? "text-[#8a8f98] hover:text-white" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Bhanuka Dilshan
        </a>
        {" • "}
        <button
          type="button"
          onClick={() => setShowContact(true)}
          className={`transition-colors duration-150 cursor-pointer inline-flex items-center ${
            darkMode
              ? "text-[#a3a9b8] hover:text-[#eef0f5]"
              : "text-[#4b5565] hover:text-[#111827] font-medium"
          }`}
        >
          Contact for issues
        </button>
      </div>

      <ContactModal
        isOpen={showContact}
        onClose={() => setShowContact(false)}
        session={session}
        isDark={darkMode}
      />
    </>
  );
}
