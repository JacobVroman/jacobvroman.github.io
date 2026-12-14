(() => {
    const canvas = document.querySelector(".shader-background");
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
    });
    const hideCanvas = () => {
        canvas.style.display = "none";
    };
    if (!gl) {
        hideCanvas();
        return;
    }

    const vertexSource = `
        attribute vec2 position;

        void main() {
            gl_Position = vec4(position, 0.0, 1.0);
        }
    `;

    const fragmentSource = `
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif

        uniform vec2 screen_size;
        uniform float time_val;
        uniform float spin_time;
        uniform vec4 color_1;
        uniform vec4 color_2;
        uniform vec4 color_3;
        uniform float contrast;
        uniform float spin_amount;

        const float PIXEL_SIZE_FAC = 700.0;
        const float SPIN_EASE = 0.5;

        void main() {
            float screen_length = length(screen_size / 4096.0) * 4096.0;
            float pixel_size = screen_length / PIXEL_SIZE_FAC;
            vec2 uv = (floor(gl_FragCoord.xy * (1.0 / pixel_size)) * pixel_size
                       - 0.5 * screen_size)
                      / screen_length
                      - vec2(0.12, 0.0);
            float uv_len = length(uv);

            float speed = (spin_time * SPIN_EASE * 0.2) + 302.2;
            float new_pixel_angle = atan(uv.y, uv.x)
                                  + speed
                                  - SPIN_EASE * 20.0
                                    * (spin_amount * uv_len + (1.0 - spin_amount));
            vec2 mid = (screen_size / screen_length) / 2.0;
            uv = vec2(
                uv_len * cos(new_pixel_angle) + mid.x,
                uv_len * sin(new_pixel_angle) + mid.y
            ) - mid;

            uv *= 30.0;
            float spd = time_val * 2.0;
            vec2 uv2 = vec2(uv.x + uv.y);

            for (int i = 0; i < 5; i++) {
                uv2 += sin(max(uv.x, uv.y)) + uv;
                uv += 0.5 * vec2(
                    cos(5.1123314 + 0.353 * uv2.y + spd * 0.131121),
                    sin(uv2.x - 0.113 * spd)
                );
                uv -= cos(uv.x + uv.y) - sin(uv.x * 0.711 - uv.y);
            }

            float contrast_mod = 0.25 * contrast + 0.5 * spin_amount + 1.2;
            float paint_res = min(2.0, max(0.0, length(uv) * 0.035 * contrast_mod));
            float c1p = max(0.0, 1.0 - contrast_mod * abs(1.0 - paint_res));
            float c2p = max(0.0, 1.0 - contrast_mod * abs(paint_res));
            float c3p = 1.0 - min(1.0, c1p + c2p);

            gl_FragColor = (0.3 / contrast) * color_1
                         + (1.0 - 0.3 / contrast) * (
                               color_1 * c1p
                             + color_2 * c2p
                             + vec4(c3p * color_3.rgb, c3p * color_1.a)
                         );
        }
    `;

    function compileShader(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    const vertexShader = compileShader(gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vertexShader || !fragmentShader) {
        hideCanvas();
        return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        hideCanvas();
        return;
    }

    const positionLocation = gl.getAttribLocation(program, "position");
    const screenSizeLocation = gl.getUniformLocation(program, "screen_size");
    const timeLocation = gl.getUniformLocation(program, "time_val");
    const spinTimeLocation = gl.getUniformLocation(program, "spin_time");

    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,
         1,  1,
    ]), gl.STATIC_DRAW);

    gl.useProgram(program);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
    gl.uniform4f(gl.getUniformLocation(program, "color_1"), 0, 0, 0, 1);
    gl.uniform4f(gl.getUniformLocation(program, "color_2"), 0, 0.4, 0.6, 1);
    gl.uniform4f(gl.getUniformLocation(program, "color_3"), 0.2, 0, 0.2, 1);
    gl.uniform1f(gl.getUniformLocation(program, "contrast"), 1);
    gl.uniform1f(gl.getUniformLocation(program, "spin_amount"), 1.05);

    let width = 0;
    let height = 0;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startTime = performance.now();
    let animationFrame = 0;

    function resize() {
        const cssWidth = window.innerWidth;
        const cssHeight = window.innerHeight;
        const deviceScale = Math.min(window.devicePixelRatio || 1, 1.25);
        const scale = Math.min(deviceScale, Math.sqrt(2500000 / (cssWidth * cssHeight)));
        width = Math.max(1, Math.round(cssWidth * scale));
        height = Math.max(1, Math.round(cssHeight * scale));
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        gl.uniform2f(screenSizeLocation, width, height);
        draw(performance.now());
    }

    function draw(now) {
        const elapsed = reducedMotion ? 0 : (now - startTime) / 1000;
        gl.uniform1f(timeLocation, elapsed);
        gl.uniform1f(spinTimeLocation, elapsed);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function animate(now) {
        animationFrame = 0;
        if (document.hidden) return;
        draw(now);
        animationFrame = window.requestAnimationFrame(animate);
    }

    function updateAnimation() {
        if (reducedMotion) return;
        if (document.hidden) {
            window.cancelAnimationFrame(animationFrame);
            animationFrame = 0;
        } else if (!animationFrame) {
            animationFrame = window.requestAnimationFrame(animate);
        }
    }

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", updateAnimation);
    resize();
    updateAnimation();
})();
