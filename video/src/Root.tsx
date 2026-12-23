import { cancelRender, Composition, continueRender, delayRender, Folder } from "remotion";
import { timings } from "./script/timeline";
import type { SceneId } from "./script/videoScript";
import { FPS, HEIGHT, loadFonts, WIDTH } from "./theme";
import { SingleScene, Video, videoProps } from "./Video";

const fonts = delayRender("Loading fonts");
loadFonts()
  .then(() => continueRender(fonts))
  .catch(cancelRender);

const frame = { fps: FPS, width: WIDTH, height: HEIGHT };

export const Root: React.FC = () => (
  <>
    <Composition
      id="Video"
      component={Video}
      schema={videoProps}
      defaultProps={{ captions: true, music: true, showSafeArea: false }}
      durationInFrames={timings.durationInFrames}
      {...frame}
    />
    <Folder name="Scenes">
      {timings.scenes.map((scene) => (
        <Composition
          key={scene.id}
          id={scene.id}
          component={SingleScene}
          defaultProps={{ id: scene.id as SceneId }}
          durationInFrames={scene.durationInFrames}
          {...frame}
        />
      ))}
    </Folder>
  </>
);
