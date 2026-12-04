#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import readline from 'readline';
import semver from 'semver';
import * as diff from 'diff';

const changelogPath = path.resolve(process.cwd(), 'CHANGELOG.md');

function printUsage() {
    console.log(`
Usage: node semver-release.js [options]

Options:
  --major           Increment the major version
  --minor           Increment the minor version
  --patch           Increment the patch version
  --version <ver>   Specify the new version explicitly
  --no-prefix       Disable the 'v' prefix for git tags (default: prefix with 'v')
  --no-commit       Do not commit or tag changes
  --force           Disable confirmation prompt
  --dry-run         Show what would happen without making changes
`);
}

function parseArgs(args) {
    let releaseType = null;
    let forcedVersion = null;
    let usePrefix = true;
    let doCommit = true;
    let force = false;
    let dryRun = false;

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--major') {
            releaseType = 'major';
        }
        else if (arg === '--minor') {
            releaseType = 'minor';
        }
        else if (arg === '--patch') {
            releaseType = 'patch';
        }
        else if (arg === '--version') {
            forcedVersion = args[++i];
            if (!forcedVersion) {
                console.error('Error: --version requires a version argument');
                process.exit(1);
            }
        }
        else if (arg === '--no-prefix') {
            usePrefix = false;
        }
        else if (arg === '--no-commit') {
            doCommit = false;
        }
        else if (arg === '--force') {
            force = true;
        }
        else if (arg === '--dry-run') {
            dryRun = true;
        }
        else if (arg === '--help') {
            printUsage();
            process.exit(0);
        }
    }

    if (!releaseType && !forcedVersion) {
        releaseType = 'minor';
    }

    return { releaseType, forcedVersion, usePrefix, doCommit, force, dryRun };
}

function getChangelog() {
    if (!fs.existsSync(changelogPath)) {
        console.error('Error: CHANGELOG.md not found');
        process.exit(1);
    }
    const content = fs.readFileSync(changelogPath, 'utf8');
    return { content, lines: content.split('\n') };
}

function findLastVersion(lines) {
    const versionHeaderRegex = /^## \[(.*?)\](?: - \d{4}-\d{2}-\d{2})?$/;
    for (let i = 0; i < lines.length; i++) {
        const match = lines[i].match(versionHeaderRegex);
        if (match) {
            const v = match[1];
            if (v.toLowerCase() === 'unreleased') continue;
            return v;
        }
    }
    throw new Error('Could not determine the last version from CHANGELOG.md');
}

function determineNewVersion(lastVersion, forcedVersion, releaseType) {
    if (forcedVersion) {
        const cleaned = semver.clean(forcedVersion);
        if (!cleaned) {
            throw new Error(`Invalid version format: ${forcedVersion}`);
        }
        return cleaned;
    }
    const inc = semver.inc(lastVersion, releaseType);
    if (!inc) {
        throw new Error(`Could not increment version ${lastVersion} with type ${releaseType}`);
    }
    return inc;
}

async function confirmRelease(version, force, isForcedVersion) {
    if (force || isForcedVersion) return true;

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    const confirmed = await new Promise((resolve) => {
        rl.question(`Release version ${version}? [Y/n] `, (answer) => {
            rl.close();
            resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes' || answer === '');
        });
    });

    if (!confirmed) {
        console.log('Aborted.');
        process.exit(0);
    }
    return true;
}

function extractUnreleasedContent(lines) {
    const unreleasedHeaderIndex = lines.findIndex(line => /^## \[Unreleased\]/i.test(line));
    if (unreleasedHeaderIndex === -1) throw new Error('Could not find ## [Unreleased] header');

    let nextHeaderIndex = lines.slice(unreleasedHeaderIndex + 1).findIndex(line => /^## /.test(line) || /^\[.*?\]:/.test(line));
    nextHeaderIndex = (nextHeaderIndex === -1) ? lines.length : nextHeaderIndex + unreleasedHeaderIndex + 1;

    const content = lines.slice(unreleasedHeaderIndex + 1, nextHeaderIndex);
    while (content.length > 0 && content[0].trim() === '') content.shift();
    while (content.length > 0 && content[content.length - 1].trim() === '') content.pop();

    return { content, unreleasedHeaderIndex, nextHeaderIndex };
}

function updateLinks(lines, newVersion, lastVersion, usePrefix) {
    const unreleasedLinkIndex = lines.findIndex(line => /^\[unreleased\]:/i.test(line));
    if (unreleasedLinkIndex === -1) return;

    const unreleasedLink = lines[unreleasedLinkIndex];
    const linkMatch = unreleasedLink.match(/^\[unreleased\]: (.*\/compare\/)(.*)\.\.\.(.*)$/i);
    const prefix = usePrefix ? 'v' : '';
    const newTag = `${prefix}${newVersion}`;

    if (linkMatch) {
        const [_, baseUrl, prevTag, headBranch] = linkMatch;
        lines[unreleasedLinkIndex] = `[unreleased]: ${baseUrl}${newTag}...${headBranch}`;
        lines.splice(unreleasedLinkIndex + 1, 0, `[${newVersion}]: ${baseUrl}${prevTag}...${newTag}`);
    } else {
        const lastVersionLinkIndex = lines.findIndex(line => line.startsWith(`[${lastVersion}]:`));
        if (lastVersionLinkIndex !== -1) {
            const match = lines[lastVersionLinkIndex].match(/^\[.*?\]: (.*\/compare\/)(.*)\.\.\.(.*)$/);
            if (match) {
                const [_, baseUrl, __, oldCurTag] = match;
                const headBranch = unreleasedLink.match(/\.\.\.(.*)$/)?.[1] || 'main';
                lines[unreleasedLinkIndex] = `[unreleased]: ${baseUrl}${newTag}...${headBranch}`;
                lines.splice(unreleasedLinkIndex + 1, 0, `[${newVersion}]: ${baseUrl}${oldCurTag}...${newTag}`);
            }
        }
    }
}

function gitCommitAndTag(version, usePrefix, dryRun) {
    const tag = (usePrefix ? 'v' : '') + version;
    if (dryRun) {
        console.log('[Dry Run] Would execute: git add CHANGELOG.md');
        console.log(`[Dry Run] Would execute: git commit -m "release: ${version}"`);
        console.log(`[Dry Run] Would execute: git tag -a ${tag} -m "release: ${version}"`);
        return;
    }
    try {
        execSync(`git add CHANGELOG.md`, { stdio: 'inherit' });
        execSync(`git commit -m "release: ${version}"`, { stdio: 'inherit' });
        execSync(`git tag -a ${tag} -m "release: ${version}"`, { stdio: 'inherit' });
        console.log(`Committed and tagged as ${tag}`);
    } catch (e) {
        console.error('Error: Failed to commit or tag.');
        throw e;
    }
}

async function run() {
    const { releaseType, forcedVersion, usePrefix, doCommit, force, dryRun } = parseArgs(process.argv.slice(2));
    const { lines } = getChangelog();

    const lastVersion = findLastVersion(lines);
    if (!semver.valid(lastVersion)) {
        throw new Error(`Last version found in CHANGELOG.md is not a valid semver: ${lastVersion}`);
    }
    console.log(`Last version found: ${lastVersion}`);

    const newVersion = determineNewVersion(lastVersion, forcedVersion, releaseType);
    console.log(`New version: ${newVersion}`);

    if (!dryRun) {
        await confirmRelease(newVersion, force, !!forcedVersion);
    }

    const { content: unreleasedContent, unreleasedHeaderIndex, nextHeaderIndex } = extractUnreleasedContent(lines);
    if (unreleasedContent.length === 0) console.warn('Warning: [Unreleased] section is empty.');

    const today = new Date().toISOString().split('T')[0];
    const newChangelogLines = [
        ...lines.slice(0, unreleasedHeaderIndex + 1),
        '', '', `## [${newVersion}] - ${today}`
    ];

    if (unreleasedContent.length > 0) {
        newChangelogLines.push('', ...unreleasedContent);
    }

    if (nextHeaderIndex < lines.length) newChangelogLines.push('', '');
    newChangelogLines.push(...lines.slice(nextHeaderIndex));

    updateLinks(newChangelogLines, newVersion, lastVersion, usePrefix);

    const newContent = newChangelogLines.join('\n');

    if (dryRun) {
        console.log(`\n[Dry Run] Target version: ${newVersion}`);
        console.log('[Dry Run] Diff for CHANGELOG.md:');
        const changes = diff.createPatch('CHANGELOG.md', lines.join('\n'), newContent);
        console.log(changes);
    } else {
        fs.writeFileSync(changelogPath, newContent);
        console.log('Updated CHANGELOG.md');
    }

    if (doCommit) {
        gitCommitAndTag(newVersion, usePrefix, dryRun);
    }
}

run().catch(err => {
    console.error(err.message);
    process.exit(1);
});
