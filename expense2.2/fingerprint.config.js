/**
 * The "runtime version" is a hash of everything native. An update reaches an installed APK only if
 * the hashes match. Version numbers are left out, so raising them does not cut off updates.
 */
module.exports = {
  sourceSkips: ['ExpoConfigVersions', 'PackageJsonAndroidAndIosScriptsIfNotContainRun'],
};
