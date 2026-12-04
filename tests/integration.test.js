import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pkgRoot = path.resolve(__dirname, '..');
const scriptPath = path.resolve(pkgRoot, 'bin/semver-release.js');

describe('semver-release integration', () => {
    let testDir;
    let changelogPath;

    beforeEach(() => {
        testDir = fs.mkdtempSync(path.join(process.cwd(), 'test-release-'));
        changelogPath = path.join(testDir, 'CHANGELOG.md');
        
        const initialChangelog = `# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added
- New feature

## [1.0.0] - 2026-06-01

### Added
- Initial release

[unreleased]: https://github.com/user/repo/compare/v1.0.0...main
[1.0.0]: https://github.com/user/repo/compare/v0.9.0...v1.0.0
`;
        fs.writeFileSync(changelogPath, initialChangelog);
    });

    afterEach(() => {
        fs.rmSync(testDir, { recursive: true, force: true });
    });

    const runScript = (args = []) => {
        return execSync(`node ${scriptPath} ${args.join(' ')} --no-commit --force`, {
            cwd: testDir,
            encoding: 'utf8',
            env: { ...process.env, LANG: 'en_US.UTF-8' }
        });
    };

    it('defaults to minor release', () => {
        runScript([]);
        const content = fs.readFileSync(changelogPath, 'utf8');
        expect(content).toContain('## [1.1.0] -');
        expect(content).toContain('[1.1.0]: https://github.com/user/repo/compare/v1.0.0...v1.1.0');
        expect(content).toContain('[unreleased]: https://github.com/user/repo/compare/v1.1.0...main');
    });

    it('increments patch version', () => {
        runScript(['--patch']);
        const content = fs.readFileSync(changelogPath, 'utf8');
        expect(content).toContain('## [1.0.1] -');
        expect(content).toContain('[1.0.1]: https://github.com/user/repo/compare/v1.0.0...v1.0.1');
    });

    it('increments major version', () => {
        runScript(['--major']);
        const content = fs.readFileSync(changelogPath, 'utf8');
        expect(content).toContain('## [2.0.0] -');
        expect(content).toContain('[2.0.0]: https://github.com/user/repo/compare/v1.0.0...v2.0.0');
    });

    it('uses a specific version', () => {
        runScript(['--version', '1.2.3-beta.1']);
        const content = fs.readFileSync(changelogPath, 'utf8');
        expect(content).toContain('## [1.2.3-beta.1] -');
        expect(content).toContain('[1.2.3-beta.1]: https://github.com/user/repo/compare/v1.0.0...v1.2.3-beta.1');
    });

    it('adds two blank lines before level-2 headings', () => {
        runScript(['--patch']);
        const content = fs.readFileSync(changelogPath, 'utf8');
        // Check for two blank lines between the new version and the old version
        // The regex looks for \n (end of previous version content) + \n + \n + ## [1.0.0]
        expect(content).toMatch(/\n\n\n## \[1.0.0\]/);
    });

    it('moves unreleased content to new version', () => {
        runScript(['--patch']);
        const content = fs.readFileSync(changelogPath, 'utf8');
        const lines = content.split('\n');
        const newVersionIndex = lines.findIndex(l => l.startsWith('## [1.0.1]'));
        const nextHeadingIndex = lines.findIndex((l, i) => i > newVersionIndex && l.startsWith('## [1.0.0]'));
        
        const sectionContent = lines.slice(newVersionIndex, nextHeadingIndex).join('\n');
        expect(sectionContent).toContain('### Added');
        expect(sectionContent).toContain('- New feature');
        
        const unreleasedSection = lines.slice(lines.findIndex(l => l.startsWith('## [Unreleased]')), newVersionIndex).join('\n');
        expect(unreleasedSection).not.toContain('- New feature');
    });

    it('works when the previous version has a pre-release tag', () => {
        const preReleaseChangelog = `# Changelog

## [Unreleased]

### Added
- Bug fix

## [1.2.3-rc.2] - 2026-06-05

[unreleased]: https://github.com/user/repo/compare/v1.2.3-rc.2...main
[1.2.3-rc.2]: https://github.com/user/repo/compare/v1.2.3-rc.1...v1.2.3-rc.2
`;
        fs.writeFileSync(changelogPath, preReleaseChangelog);

        runScript(['--patch']);
        const content = fs.readFileSync(changelogPath, 'utf8');

        // It should increment based on the numeric part, completing the version
        expect(content).toContain('## [1.2.3] -');
        expect(content).toContain('[1.2.3]: https://github.com/user/repo/compare/v1.2.3-rc.2...v1.2.3');
        expect(content).toContain('[unreleased]: https://github.com/user/repo/compare/v1.2.3...main');
    });
});
