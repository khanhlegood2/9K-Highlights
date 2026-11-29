export default {
  plugins: {
    // The Game9K grounds are inlined at their @import, and the built-in grounds
    // are pulled inside @layer base, so a preset is never repainted by the
    // reader's own :root block whatever order the bundler emits things in.
    "postcss-import": {},
    "@tailwindcss/postcss": {},
  },
};
