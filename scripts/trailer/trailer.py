#!/usr/bin/env python3
"""Film the trailer: the website, Wait for Me! and the World Tour.

    python3 scripts/trailer/trailer.py                  film, edit and save trailer/trailer.mp4
    python3 scripts/trailer/trailer.py --only ski,lake  film those shots again, then edit
    python3 scripts/trailer/trailer.py --edit           keep the footage and redo the edit
    python3 scripts/trailer/trailer.py --still 12.5     save one frame of the edit, to check it
    python3 scripts/trailer/trailer.py --edit --share   also replace the lighter copy on the site and the README's preview
    python3 scripts/trailer/trailer.py --vertical       the same for Reels and TikTok, saved as trailer/trailer-vertical.mp4

Every option also works with --vertical, which keeps its own footage.

It needs a Mac with Google Chrome and the Xcode command line tools, and nothing
else. Everything happens on this computer: the pages are served from public/,
filmed in a Chrome window and encoded by macOS.
"""
import argparse, base64, concurrent.futures, http.server, json, os, shutil, socket, struct, subprocess, tempfile, threading, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'trailer')
FOOTAGE = os.environ.get('TRAILER_FOOTAGE') or os.path.join(tempfile.gettempdir(), 'home-trailer')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'


class Server(http.server.SimpleHTTPRequestHandler):
    """The site, plus the trailer's own files. Pages send their frames back here."""
    protocol_version = 'HTTP/1.1'

    def translate_path(self, path):
        path = path.split('?')[0].split('#')[0]
        for prefix, folder in (('/_trailer/', HERE), ('/_footage/', FOOTAGE)):
            if path.startswith(prefix):
                return os.path.join(folder, os.path.normpath('/' + path[len(prefix):]).lstrip('/'))
        return os.path.join(ROOT, 'public', os.path.normpath('/' + path).lstrip('/')) + ('/' if path.endswith('/') else '')

    def do_POST(self):
        body = self.rfile.read(int(self.headers['Content-Length']))
        target = self.translate_path(self.path)
        if not self.path.startswith('/_footage/'):
            return self.send_error(403)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, 'wb') as file:
            file.write(body)
        self.send_response(204)
        self.end_headers()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *_):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            pass  # The window closed.


class Closed(Exception):
    """Someone closed the window, or Chrome."""


def steady(name, work):
    """Windows get closed by hand. Start again in a new one when that happens."""
    for _ in range(4):
        try:
            return work()
        except Closed:
            print(f'  {name}: its window closed, starting again', flush=True)
    raise SystemExit('Chrome keeps closing. Run this again and leave its windows open until the end.')


class Tab:
    """A visible Chrome window, driven over its debugging port."""

    def __init__(self, port, width, height, scale=1, left=0):
        try:
            about = json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json/version'))
        except OSError:
            raise Closed
        self.browser = Socket(about['webSocketDebuggerUrl'])
        self.context = self.browser.call('Target.createBrowserContext')['browserContextId']
        self.id = self.browser.call('Target.createTarget', url='about:blank', browserContextId=self.context, newWindow=True, width=1000, height=700, left=left, top=40)['targetId']
        self.socket = Socket(f'ws://127.0.0.1:{port}/devtools/page/{self.id}')
        for domain in ('Page', 'Runtime'):
            self.call(domain + '.enable')
        self.call('Emulation.setFocusEmulationEnabled', enabled=True)
        self.call('Emulation.setDeviceMetricsOverride', width=width, height=height, deviceScaleFactor=scale, mobile=False)
        self.call('Emulation.setScrollbarsHidden', hidden=True)

    def call(self, method, **values):
        return self.socket.call(method, **values)

    def run(self, code):
        result = self.call('Runtime.evaluate', expression='(async () => {' + code + '})()', awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in result:
            raise RuntimeError(result['exceptionDetails'].get('exception', {}).get('description', 'script failed'))
        return result['result'].get('value')

    def open(self, url):
        self.call('Page.navigate', url=url)
        for _ in range(200):
            time.sleep(.05)
            if self.run('return location.href !== "about:blank" && document.readyState === "complete"'):
                return self.run('await document.fonts.ready')
        raise RuntimeError('did not load: ' + url)

    def close(self):
        try:
            # Closes its window too, if that is still open.
            self.browser.call('Target.disposeBrowserContext', browserContextId=self.context)
        except Closed:
            pass
        self.browser.link.close()
        self.socket.link.close()


class Socket:
    """Just enough WebSocket to talk to Chrome."""

    def __init__(self, url):
        host, path = url[5:].split('/', 1)
        name, port = host.split(':')
        try:
            self.link = socket.create_connection((name, int(port)))
        except OSError:
            raise Closed
        self.link.settimeout(600)
        key = base64.b64encode(os.urandom(16)).decode()
        self.link.sendall(f'GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        self.spare = b''
        while b'\r\n\r\n' not in self.spare:
            data = self.link.recv(4096)
            if not data:
                raise Closed
            self.spare += data
        self.spare = self.spare.split(b'\r\n\r\n', 1)[1]
        self.count = 0

    def read(self, size):
        parts = [self.spare]
        have = len(self.spare)
        while have < size:
            try:
                data = self.link.recv(1 << 20)
            except ConnectionError:
                data = b''
            if not data:
                raise Closed
            parts.append(data)
            have += len(data)
        data = b''.join(parts)
        self.spare = data[size:]
        return data[:size]

    def message(self):
        whole = b''
        while True:
            first, second = self.read(2)
            size = second & 127
            if size == 126:
                size = struct.unpack('>H', self.read(2))[0]
            elif size == 127:
                size = struct.unpack('>Q', self.read(8))[0]
            part = self.read(size)
            if first & 15 == 9:
                continue
            whole += part
            if first & 128:
                return json.loads(whole)

    def call(self, method, **values):
        self.count += 1
        data = json.dumps({'id': self.count, 'method': method, 'params': values}).encode()
        size = len(data)
        head = bytes([129]) + (bytes([128 | size]) if size < 126 else bytes([254]) + struct.pack('>H', size) if size < 65536 else bytes([255]) + struct.pack('>Q', size))
        try:
            self.link.sendall(head + bytes(4) + data)  # An all-zero mask leaves the data as it is.
        except ConnectionError:
            raise Closed
        while True:
            reply = self.message()
            if reply.get('id') == self.count:
                if any(word in str(reply.get('error')) for word in ('closed', 'No target', 'detached')):
                    raise Closed
                if 'error' in reply:
                    raise RuntimeError(method + ': ' + json.dumps(reply['error']))
                return reply['result']


def chrome():
    """Use the Chrome at CHROME_PORT, or open one with a profile of its own."""
    if os.environ.get('CHROME_PORT'):
        return int(os.environ['CHROME_PORT']), None
    profile = tempfile.mkdtemp(prefix='trailer-chrome-')
    process = subprocess.Popen([CHROME, '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', 'about:blank'], stderr=subprocess.DEVNULL)
    for _ in range(100):
        time.sleep(.1)
        if os.path.exists(profile + '/DevToolsActivePort'):
            process.profile = profile
            return int(open(profile + '/DevToolsActivePort').readline()), process
    process.terminate()
    raise RuntimeError('Chrome did not start')


def clock(options):
    with open(os.path.join(HERE, 'clock.js')) as file:
        return file.read() + f'\nFilm.vertical = {json.dumps(options.vertical)};'


def listing(port, site, options):
    """What scenes.js can film."""
    tab = Tab(port, 800, 600)
    try:
        tab.call('Page.addScriptToEvaluateOnNewDocument', source=clock(options))
        tab.open(site + 'mark.svg')
        tab.run(open(os.path.join(HERE, 'scenes.js')).read())
        return tab.run('return Object.fromEntries(Object.entries(Film.scenes).map(([name, { path, theme, seconds, view, page }]) => [name, { path, theme, seconds, view, page }]))')
    finally:
        tab.close()


def film(port, site, name, scene, options, left):
    fps = options.fps
    folder = os.path.join(FOOTAGE, name)
    shutil.rmtree(folder, ignore_errors=True)
    os.makedirs(folder)
    tab = Tab(port, *scene['view'], left)
    began = time.time()
    try:
        tab.call('Emulation.setEmulatedMedia', features=[{'name': 'prefers-color-scheme', 'value': scene['theme']}, {'name': 'prefers-reduced-motion', 'value': 'no-preference'}])
        for script in (clock(options), open(os.path.join(HERE, 'tidy.js')).read()):
            tab.call('Page.addScriptToEvaluateOnNewDocument', source=script)
        tab.open(site + scene['path'])
        tab.run(open(os.path.join(HERE, 'scenes.js')).read())
        if scene.get('page'):
            tab.run(f'await Film.scenes.{name}.ready?.()')
            total = round(scene['seconds'] * fps)
            for i in range(total):
                tab.run(f'await Film.scenes.{name}.act?.({i / fps}, {1 / fps}); Film.step({1000 / fps}); await Film.painted()')
                shot = tab.call('Page.captureScreenshot', format='jpeg', quality=94)['data']
                with open(f'{folder}/{i:05}.jpg', 'wb') as file:
                    file.write(base64.b64decode(shot))
        else:
            total = tab.run(f'return Film.scenes.{name}.film({json.dumps(name)}, {fps})')
    finally:
        tab.close()
    print(f'  {name}: {total} frames in {time.time() - began:.0f} s', flush=True)


def animate(folder, target, fps):
    """Join WebP pictures into one that moves."""
    def chunk(name, data):
        return name + struct.pack('<I', len(data)) + data + b'\0' * (len(data) % 2)

    def small(number):
        return struct.pack('<I', number)[:3]

    frames = b''
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), 'rb') as file:
            data = file.read()
        at, picture = 12, b''
        while at < len(data):
            kind, size = data[at:at + 4], struct.unpack('<I', data[at + 4:at + 8])[0]
            if kind == b'VP8 ':
                picture = chunk(kind, data[at + 8:at + 8 + size])
                width, height = (side & 0x3fff for side in struct.unpack('<HH', data[at + 14:at + 18]))
            at += 8 + size + size % 2
        frames += chunk(b'ANMF', bytes(6) + small(width - 1) + small(height - 1) + small(round(1000 / fps)) + b'\2' + picture)
    body = b'WEBP' + chunk(b'VP8X', b'\2' + bytes(3) + small(width - 1) + small(height - 1)) + chunk(b'ANIM', bytes(6)) + frames
    with open(target, 'wb') as file:
        file.write(b'RIFF' + struct.pack('<I', len(body)) + body)


def edit(port, site, options):
    """Put the shots together, play the music and encode both."""
    os.makedirs(OUT, exist_ok=True)

    def once(work):
        tab = Tab(port, 1280, 720)
        try:
            tab.open(site + '_trailer/edit.html' + '?vertical' * options.vertical)
            return tab.run(work)
        finally:
            tab.close()

    def crew(work):
        return steady('edit', lambda: once(work))

    if options.still is not None:
        crew(f'await Edit.still({options.still})')
        still = os.path.join(OUT, f'still-{options.still:g}{"-vertical" * options.vertical}.jpg')
        shutil.copyfile(os.path.join(FOOTAGE, 'still.jpg'), still)
        return print('Saved', os.path.relpath(still))

    began = time.time()
    shutil.rmtree(os.path.join(FOOTAGE, 'edit'), ignore_errors=True)
    total = round(crew('return Edit.seconds') * options.fps)
    parts = 5
    edges = [round(total * i / parts) for i in range(parts + 1)]
    with concurrent.futures.ThreadPoolExecutor(parts + 2) as pool:
        jobs = [pool.submit(crew, f'await Edit.frames({first}, {last}, {options.fps})') for first, last in zip(edges, edges[1:])]
        jobs.append(pool.submit(crew, 'await Edit.sound()'))
        encoder = os.path.join(FOOTAGE, 'encode')
        jobs.append(pool.submit(subprocess.run, ['swiftc', '-suppress-warnings', '-O', '-swift-version', '5', '-o', encoder, os.path.join(HERE, 'encode.swift')], check=True))
        for job in jobs:
            job.result()
    print(f'  edit: {total} frames in {time.time() - began:.0f} s', flush=True)
    name = 'trailer-vertical.mp4' if options.vertical else 'trailer.mp4'
    video = os.path.join(OUT, name)
    # macOS leaves scraps beside a film as it finishes one, so do that out of the way.
    with tempfile.TemporaryDirectory() as folder:
        film = os.path.join(folder, name)
        for target, megabits in [(video, 12)] + [(os.path.join(ROOT, 'public', name), 4.5)] * options.share:
            subprocess.run([encoder, os.path.join(FOOTAGE, 'edit'), os.path.join(FOOTAGE, 'edit.wav'), film, str(options.fps), str(megabits)], check=True)
            shutil.move(film, target)
            print(f'Saved {os.path.relpath(target)} ({os.path.getsize(target) / 1e6:.0f} MB)', flush=True)
    shutil.rmtree(os.path.join(FOOTAGE, 'edit'))
    if options.share and not options.vertical:
        shutil.rmtree(os.path.join(FOOTAGE, 'preview'), ignore_errors=True)
        crew('await Edit.preview(15)')
        preview = os.path.join(ROOT, 'docs', 'trailer.webp')
        animate(os.path.join(FOOTAGE, 'preview'), preview, 15)
        print(f'Saved {os.path.relpath(preview)} ({os.path.getsize(preview) / 1e6:.1f} MB)', flush=True)


def main():
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument('--only', help='film just these shots, separated by commas')
    options.add_argument('--edit', action='store_true', help='keep the footage')
    options.add_argument('--film', action='store_true', help='stop after filming')
    options.add_argument('--still', type=float, help='save one frame of the edit')
    options.add_argument('--share', action='store_true', help='replace the copy on the site and the preview in the README')
    options.add_argument('--vertical', action='store_true', help='make the tall version, for phones')
    options.add_argument('--fps', type=int, default=60)
    options = options.parse_args()
    if options.vertical:
        global FOOTAGE
        FOOTAGE += '-vertical'

    os.makedirs(FOOTAGE, exist_ok=True)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Server)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    site = f'http://127.0.0.1:{server.server_port}/'
    port, process = chrome()
    print('Chrome opens a few windows. Leave them open; they close by themselves.', flush=True)
    try:
        scenes = steady('scenes', lambda: listing(port, site, options))
        if not options.edit and options.still is None:
            names = options.only.split(',') if options.only else sorted(scenes, key=lambda name: -scenes[name]['seconds'])
            print(f'Filming {len(names)} shots', flush=True)
            with concurrent.futures.ThreadPoolExecutor(4) as crew:
                jobs = [crew.submit(steady, name, lambda name=name, i=i: film(port, site, name, scenes[name], options, 40 + 120 * (i % 4))) for i, name in enumerate(names)]
                for job in jobs:
                    job.result()
        if options.film:
            return
        edit(port, site, options)
    finally:
        if process:
            process.terminate()
            process.wait()
            shutil.rmtree(process.profile, ignore_errors=True)


if __name__ == '__main__':
    main()
