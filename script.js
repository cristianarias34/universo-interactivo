document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('universe-canvas');
    const ctx = canvas.getContext('2d');
    const customCursor = document.getElementById('custom-cursor');
    const uiGuide = document.getElementById('ui-guide');

    let stars = [];
    let supernovaParticles = [];
    let stardustParticles = [];
    let fluidWakes = [];
    
    // Active pointers (for Multitouch support)
    const activePointers = {}; // Key: pointerId, Value: {x, y, lastX, lastY, pressTime, isHolding, gravityStrength}

    // Color/Galaxy Themes
    const THEMES = [
        {
            name: 'Aetherial',
            spaceBg: '#020208',
            nebula1: 'rgba(112, 0, 255, 0.12)',
            nebula2: 'rgba(0, 180, 255, 0.15)',
            nebula3: 'rgba(255, 0, 150, 0.08)',
            starColors: ['255, 255, 255', '0, 210, 255', '173, 216, 230', '255, 182, 193'],
            trailColors: ['0, 210, 255', '112, 0, 255', '255, 255, 255']
        },
        {
            name: 'Sakura',
            spaceBg: '#080104',
            nebula1: 'rgba(255, 0, 100, 0.12)',
            nebula2: 'rgba(120, 0, 200, 0.12)',
            nebula3: 'rgba(255, 100, 150, 0.06)',
            starColors: ['255, 255, 255', '255, 192, 203', '255, 105, 180', '219, 112, 147'],
            trailColors: ['255, 20, 147', '186, 85, 211', '255, 240, 245']
        },
        {
            name: 'Aurora',
            spaceBg: '#010606',
            nebula1: 'rgba(0, 230, 150, 0.11)',
            nebula2: 'rgba(0, 150, 220, 0.12)',
            nebula3: 'rgba(100, 255, 200, 0.06)',
            starColors: ['255, 255, 255', '144, 238, 144', '64, 224, 208', '127, 255, 212'],
            trailColors: ['50, 205, 50', '0, 206, 209', '255, 255, 255']
        },
        {
            name: 'Phoenix',
            spaceBg: '#0a0301',
            nebula1: 'rgba(255, 70, 0, 0.12)',
            nebula2: 'rgba(230, 180, 0, 0.10)',
            nebula3: 'rgba(255, 0, 50, 0.06)',
            starColors: ['255, 255, 255', '255, 215, 0', '255, 165, 0', '255, 69, 0'],
            trailColors: ['255, 69, 0', '255, 215, 0', '255, 255, 255']
        }
    ];
    let currentThemeIndex = 0;

    // Physics Engine Settings
    const STAR_DENSITY = 9500;
    const MAX_CONNECTION_DISTANCE = 110;
    const MOUSE_CONNECTION_DISTANCE = 170;
    let tiltX = 0;
    let tiltY = 0;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let hasInteracted = false;
    let lastTapTime = 0;

    // Apply color theme to CSS Variables
    function applyTheme(theme) {
        const root = document.documentElement;
        root.style.setProperty('--space-bg', theme.spaceBg);
        root.style.setProperty('--nebula-color-1', theme.nebula1);
        root.style.setProperty('--nebula-color-2', theme.nebula2);
        root.style.setProperty('--nebula-color-3', theme.nebula3);
    }

    // Switch to next theme (galaxy)
    function nextTheme() {
        currentThemeIndex = (currentThemeIndex + 1) % THEMES.length;
        applyTheme(THEMES[currentThemeIndex]);
        
        // Haptic feedback for switching galaxies
        vibrate(35);

        // Shift existing stars colors to fit new theme
        stars.forEach(star => {
            const palette = THEMES[currentThemeIndex].starColors;
            star.color = palette[Math.floor(Math.random() * palette.length)];
        });
    }

    // Safe vibration wrapper
    function vibrate(duration) {
        if (navigator.vibrate) {
            navigator.vibrate(duration);
        }
    }

    // Handle Window Resizing
    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        initStars();
    }

    // Initialize Stars
    function initStars() {
        stars = [];
        const area = canvas.width * canvas.height;
        const starCount = Math.min(Math.floor(area / STAR_DENSITY), 200);

        for (let i = 0; i < starCount; i++) {
            stars.push(new Star());
        }
    }

    // Star Class
    class Star {
        constructor() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
            
            // Elegant slow base drift speeds
            this.baseVx = (Math.random() - 0.5) * 0.22;
            this.baseVy = (Math.random() - 0.5) * 0.22;
            
            this.vx = this.baseVx;
            this.vy = this.baseVy;
            
            const rand = Math.random();
            if (rand > 0.95) {
                this.radius = Math.random() * 1.5 + 1.4; // Glowing giants
            } else if (rand > 0.70) {
                this.radius = Math.random() * 0.6 + 0.8;
            } else {
                this.radius = Math.random() * 0.4 + 0.3; // Stardust background
            }

            this.baseOpacity = Math.random() * 0.6 + 0.25;
            this.opacity = this.baseOpacity;
            this.twinkleSpeed = Math.random() * 0.02 + 0.005;
            this.twinkleFactor = Math.random() * Math.PI;

            const palette = THEMES[currentThemeIndex].starColors;
            this.color = palette[Math.floor(Math.random() * palette.length)];
        }

        update() {
            // Apply fluid resistance and return towards base velocity
            this.vx += (this.baseVx - this.vx) * 0.045;
            this.vy += (this.baseVy - this.vy) * 0.045;

            // Apply Gyroscope tilt force
            this.vx += tiltX * 0.025;
            this.vy += tiltY * 0.025;

            // Apply fluid wake currents
            fluidWakes.forEach(wake => {
                const dx = this.x - wake.x;
                const dy = this.y - wake.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < wake.radius) {
                    const force = (1 - (dist / wake.radius)) * 0.28;
                    this.vx += wake.vx * force;
                    this.vy += wake.vy * force;
                }
            });

            // Apply Gravity Wells (Touch Hold)
            Object.values(activePointers).forEach(pt => {
                if (pt.isHolding) {
                    const dx = pt.x - this.x;
                    const dy = pt.y - this.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);

                    if (dist < 320 && dist > 10) {
                        const pullFactor = (320 - dist) * 0.0006 * pt.gravityStrength;
                        const orbitFactor = (320 - dist) * 0.0016 * pt.gravityStrength;

                        // Unit vectors
                        const ux = dx / dist;
                        const uy = dy / dist;
                        // Orthogonal vector (perpendicular direction for orbital rotation)
                        const px = -uy;
                        const py = ux;

                        this.vx += ux * pullFactor + px * orbitFactor;
                        this.vy += uy * pullFactor + py * orbitFactor;
                    }
                }
            });

            // Limit maximum speed to keep system elegant and stable
            const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
            const maxSpeed = 4.2;
            if (currentSpeed > maxSpeed) {
                this.vx = (this.vx / currentSpeed) * maxSpeed;
                this.vy = (this.vy / currentSpeed) * maxSpeed;
            }

            // Move
            this.x += this.vx;
            this.y += this.vy;

            // Screen wrapping
            if (this.x < -10) this.x = canvas.width + 10;
            if (this.x > canvas.width + 10) this.x = -10;
            if (this.y < -10) this.y = canvas.height + 10;
            if (this.y > canvas.height + 10) this.y = -10;

            // Twinkle
            this.twinkleFactor += this.twinkleSpeed;
            this.opacity = this.baseOpacity + Math.sin(this.twinkleFactor) * 0.2;
            this.opacity = Math.max(0.1, Math.min(this.opacity, 1));
        }

        draw() {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${this.color}, ${this.opacity})`;
            
            if (this.radius > 1.2) {
                ctx.shadowBlur = 12;
                ctx.shadowColor = `rgba(${this.color}, ${this.opacity})`;
            } else {
                ctx.shadowBlur = 0;
            }
            
            ctx.fill();
        }
    }

    // Stardust Sparkles Class (Visual Drag Trails)
    class StardustParticle {
        constructor(x, y, vx, vy) {
            this.x = x;
            this.y = y;
            // Ejected slowly with minor variance
            this.vx = vx * 0.15 + (Math.random() - 0.5) * 0.5;
            this.vy = vy * 0.15 + (Math.random() - 0.5) * 0.5;
            this.radius = Math.random() * 1.5 + 0.6;
            
            const palette = THEMES[currentThemeIndex].trailColors;
            this.color = palette[Math.floor(Math.random() * palette.length)];
            
            this.life = Math.random() * 30 + 20;
            this.age = 0;
            this.opacity = 1;
        }

        update() {
            this.x += this.vx;
            this.y += this.vy;
            this.vx *= 0.96;
            this.vy *= 0.96;
            this.age++;
            this.opacity = 1 - (this.age / this.life);
        }

        draw() {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${this.color}, ${this.opacity * 0.85})`;
            ctx.shadowBlur = 8;
            ctx.shadowColor = `rgba(${this.color}, ${this.opacity})`;
            ctx.fill();
        }
    }

    // Supernova Particle Class (Tap explosion)
    class SupernovaParticle {
        constructor(x, y) {
            this.x = x;
            this.y = y;
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 5 + 2;
            this.vx = Math.cos(angle) * speed;
            this.vy = Math.sin(angle) * speed;
            this.radius = Math.random() * 2.2 + 0.8;
            this.drag = Math.random() * 0.03 + 0.94;
            
            const palette = THEMES[currentThemeIndex].trailColors;
            this.color = palette[Math.floor(Math.random() * palette.length)];
            
            this.life = Math.random() * 35 + 35;
            this.age = 0;
            this.opacity = 1;
        }

        update() {
            this.vx *= this.drag;
            this.vy *= this.drag;
            this.x += this.vx;
            this.y += this.vy;
            this.age++;
            this.opacity = 1 - (this.age / this.life);
        }

        draw() {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${this.color}, ${this.opacity})`;
            ctx.shadowBlur = 12;
            ctx.shadowColor = `rgba(${this.color}, ${this.opacity})`;
            ctx.fill();
        }
    }

    // Trigger Supernova Explosion
    function triggerSupernova(x, y) {
        vibrate(20); // Small haptic bump
        const count = window.innerWidth <= 480 ? 25 : 50;
        for (let i = 0; i < count; i++) {
            supernovaParticles.push(new SupernovaParticle(x, y));
        }
    }

    // Draw Constellation Lines & Gravity Wells
    function drawConnections() {
        // Draw active gravity wells
        Object.values(activePointers).forEach(pt => {
            if (pt.isHolding) {
                const radius = 25 * pt.gravityStrength;
                
                // Outer ring
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(0, 210, 255, ${0.4 * pt.gravityStrength})`;
                ctx.lineWidth = 1;
                ctx.shadowBlur = 15;
                ctx.shadowColor = 'rgba(0, 210, 255, 0.6)';
                ctx.stroke();

                // Core hole
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, radius * 0.4, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(0, 0, 0, ${0.95 * pt.gravityStrength})`;
                ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * pt.gravityStrength})`;
                ctx.lineWidth = 1.5;
                ctx.shadowBlur = 20;
                ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
                ctx.fill();
                ctx.stroke();
            }
        });

        // Draw connections between stars
        for (let i = 0; i < stars.length; i++) {
            let connections = 0;
            
            for (let j = i + 1; j < stars.length; j++) {
                if (connections >= 4) break;

                const dx = stars[i].x - stars[j].x;
                const dy = stars[i].y - stars[j].y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < MAX_CONNECTION_DISTANCE) {
                    connections++;
                    const opacity = (1 - (distance / MAX_CONNECTION_DISTANCE)) * 0.14;
                    ctx.beginPath();
                    ctx.moveTo(stars[i].x, stars[i].y);
                    ctx.lineTo(stars[j].x, stars[j].y);
                    ctx.lineWidth = 0.55;
                    ctx.strokeStyle = `rgba(173, 216, 230, ${opacity})`;
                    ctx.shadowBlur = 0;
                    ctx.stroke();
                }
            }

            // Draw connections to active fingers/pointer
            Object.values(activePointers).forEach(pt => {
                const dx = stars[i].x - pt.x;
                const dy = stars[i].y - pt.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < MOUSE_CONNECTION_DISTANCE) {
                    const opacity = (1 - (distance / MOUSE_CONNECTION_DISTANCE)) * 0.35;
                    ctx.beginPath();
                    ctx.moveTo(stars[i].x, stars[i].y);
                    ctx.lineTo(pt.x, pt.y);
                    ctx.lineWidth = 0.75;
                    
                    const themeColors = THEMES[currentThemeIndex].trailColors;
                    ctx.strokeStyle = `rgba(${themeColors[0]}, ${opacity})`;
                    ctx.shadowBlur = 0;
                    ctx.stroke();
                }
            });
        }
    }

    // Animation Render Loop
    function animate() {
        // Space trails (clear with slight opacity)
        ctx.fillStyle = 'rgba(2, 2, 8, 0.28)';
        ctx.shadowBlur = 0;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Smooth Gyroscope Tilt integration (linear interpolation)
        tiltX += (targetTiltX - tiltX) * 0.08;
        tiltY += (targetTiltY - tiltY) * 0.08;

        // Update Wakes decay
        fluidWakes.forEach(wake => {
            wake.vx *= 0.94;
            wake.vy *= 0.94;
            wake.radius *= 0.98;
        });
        fluidWakes = fluidWakes.filter(w => w.radius > 5 && Math.abs(w.vx) + Math.abs(w.vy) > 0.05);

        // Update & Draw Stars
        stars.forEach(star => {
            star.update();
            star.draw();
        });

        // Update & Draw Stardust Drag Trails
        for (let i = stardustParticles.length - 1; i >= 0; i--) {
            const p = stardustParticles[i];
            p.update();
            p.draw();
            if (p.age >= p.life) {
                stardustParticles.splice(i, 1);
            }
        }

        // Update & Draw Supernova Particles
        for (let i = supernovaParticles.length - 1; i >= 0; i--) {
            const p = supernovaParticles[i];
            p.update();
            p.draw();
            if (p.age >= p.life) {
                supernovaParticles.splice(i, 1);
            }
        }

        // Constellation Lines
        drawConnections();

        // Increment active pointer presses for gravity wells
        Object.values(activePointers).forEach(pt => {
            const elapsed = Date.now() - pt.pressTime;
            if (elapsed > 240) { // Trigger gravity well if held for >240ms
                pt.isHolding = true;
                // Ramp up gravity strength
                pt.gravityStrength += (1 - pt.gravityStrength) * 0.12;
            }
        });

        requestAnimationFrame(animate);
    }

    // Hide UI Guide after first interaction
    function dismissGuide() {
        if (!hasInteracted) {
            hasInteracted = true;
            uiGuide.classList.add('hidden');
        }
    }

    // Pointer Event Listeners (Mouse & Multitouch)
    window.addEventListener('pointerdown', (e) => {
        dismissGuide();
        
        // Double-tap handler (changes theme)
        const now = Date.now();
        if (now - lastTapTime < 280) {
            nextTheme();
            lastTapTime = 0;
            return;
        }
        lastTapTime = now;

        // Register pointer
        activePointers[e.pointerId] = {
            x: e.clientX,
            y: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY,
            pressTime: Date.now(),
            isHolding: false,
            gravityStrength: 0
        };

        // Desktop custom cursor setup
        if (e.pointerType === 'mouse') {
            customCursor.style.opacity = '1';
        }
    });

    window.addEventListener('pointermove', (e) => {
        const pt = activePointers[e.pointerId];
        if (!pt) return;

        // Displace position
        pt.lastX = pt.x;
        pt.lastY = pt.y;
        pt.x = e.clientX;
        pt.y = e.clientY;

        const dx = pt.x - pt.lastX;
        const dy = pt.y - pt.lastY;
        const movementDist = Math.sqrt(dx * dx + dy * dy);

        // If pointer moves significantly, disrupt gravity well hold
        if (movementDist > 8 && !pt.isHolding) {
            pt.pressTime = Date.now(); // reset hold timer
        }

        // Emit stardust and inject fluid wake while moving
        if (movementDist > 1) {
            // Spawn stardust particles
            const starTrailCount = window.innerWidth <= 480 ? 1 : 2;
            for (let i = 0; i < starTrailCount; i++) {
                stardustParticles.push(new StardustParticle(pt.x, pt.y, dx, dy));
            }

            // Add velocity wake to vector field
            fluidWakes.push({
                x: pt.x,
                y: pt.y,
                vx: dx * 0.65,
                vy: dy * 0.65,
                radius: window.innerWidth <= 480 ? 70 : 120
            });
        }

        // Move Custom Desktop Cursor
        if (e.pointerType === 'mouse') {
            customCursor.style.opacity = '1';
            customCursor.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0)`;
        }
    });

    // Handle Pointer release
    function releasePointer(pointerId) {
        const pt = activePointers[pointerId];
        if (!pt) return;

        // Trigger supernova if released quickly (just a tap/click)
        const duration = Date.now() - pt.pressTime;
        if (duration < 240) {
            triggerSupernova(pt.x, pt.y);
        }

        delete activePointers[pointerId];
    }

    window.addEventListener('pointerup', (e) => releasePointer(e.pointerId));
    window.addEventListener('pointercancel', (e) => releasePointer(e.pointerId));
    window.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') {
            customCursor.style.opacity = '0';
        }
        releasePointer(e.pointerId);
    });

    // Gyroscope / Device Accelerometer orientation API
    if (window.DeviceOrientationEvent) {
        window.addEventListener('deviceorientation', (e) => {
            // gamma: left-to-right tilt (range: -90 to 90)
            // beta: front-to-back tilt (range: -180 to 180)
            if (e.gamma !== null && e.beta !== null) {
                // Map tilt degrees to normalized force (-1 to 1)
                targetTiltX = Math.max(-1.5, Math.min(e.gamma / 22, 1.5));
                
                // Adjust beta range: assume phone is held naturally at ~50 degrees tilt
                const naturalAngle = 50;
                targetTiltY = Math.max(-1.5, Math.min((e.beta - naturalAngle) / 22, 1.5));
            }
        }, true);
    }

    // Setup, Resize & Loop run
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();
    applyTheme(THEMES[0]);
    animate();
});
