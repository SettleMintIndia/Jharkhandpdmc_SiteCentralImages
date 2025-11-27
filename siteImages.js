import sharp from "sharp";
import axios from "axios";
import { appendFile } from "node:fs";
import moment from "moment";

process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;

const getImages = async () => {
  const result = await fetch(
    "http://143.110.244.171:3001/jpdmc/centralpdmc?mode=SITEIMAGES"
  );
  return result;
};

const getCompressedImages = async (results) => {
  try {
    const res = [];
    let counter = 1;
    for (let result of results) {
      const { FilePath, FileName } = result;
      const imageUrl = `${FilePath}${FileName}`;

      // Get image in buffer format
      const response = await axios.get(imageUrl, {
        responseType: "arraybuffer", // Set response type to arraybuffer
      });

      const buffer = Buffer.from(response.data);

      const compressedFile = await sharp(buffer, { failOnError: false })
        .jpeg()
        .resize(360, 500, {
          fit: "fill",
        })
        .toBuffer();

      console.log(result.BA_LocalID + ", counter: ", counter++);

      res.push({ ...result, compressedFile });
    }

    return res;
  } catch (error) {
    appendFile("error.txt", `${error}`, (err) => {
      if (err) throw err;
      console.log('The "error to append" was appended to file!');
    });
    console.log(error);
  }
};

const convertImagesToBase64 = async (compressedImages) => {
  try {
    const res = [];
    for (let image of compressedImages) {
      const buffer = image.compressedFile;
      const base64 = await buffer.toString("base64");
      res.push({ ...image, Base64Image: base64 });
    }
    return res;
  } catch (error) {
    console.log(error);
  }
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const pushDataToCentralPDMC = async (compressedResults) => {
  // let count = 1;
  let sizeInBytes;
  let sizeInKb;

  appendFile(
    "error.txt",
    `\n=====================================================\n`,
    (err) => {
      if (err) throw err;
      console.log("===================================");
    }
  );
  appendFile(
    "success.txt",
    `\n=====================================================\n`,
    (err) => {
      if (err) throw err;
      console.log("===================================");
    }
  );

  for (let result of compressedResults) {
    try {
      sizeInBytes = result.Base64Image.length * (3 / 4) - 2;
      sizeInKb = sizeInBytes / 1000;

      const response = await axios({
        method: "post",
        url: "https://pdmc.da.gov.in/PDMCMIAPI/api/beneficiaries/addgpsmast/bulk",
        headers: {
          "Content-Type": "application/json",
          "Api-Key": "2024031919D00512-ACD0-43B8-AEA8-E9B0C70C3B64",
        },
        data: [result],
      });

      console.log(response.data);

      // if (count === 5) break;
      // count++;

      if (response.data.Status === "Success") {
        await appendFile(
          "success.txt",
          `${moment().format("MMMM Do YYYY, h:mm:ss a")}\nStatus Code: ${
            response.status
          }, LocalID: ,${result.BA_LocalID}, Status Text: ${
            response.data.Message
          }\n\n`,
          (err) => {
            if (err) console.log(err);
          }
        );
      }
    } catch (error) {
      console.log(error.response.data);
      await appendFile(
        "error.txt",
        `${moment().format("MMMM Do YYYY, h:mm:ss a")}\nStatus Code: ${
          error.response.status
        }, \nError Message: ${error.response.data.Message},\nLocal Id: ${
          error.response.data.Data
        }, ${sizeInKb} Kb\n\n`,
        (err) => {
          if (err) console.log(err);
        }
      );
    }
    await delay(1000);
  }
};

const res = await getImages();

const images = await res.json();
console.log("images",images)
console.log("compressing images...");
const compressedImages = await getCompressedImages(images);
console.log("converting imagse to base64...");
const compressedResults = await convertImagesToBase64(compressedImages);
console.log("deleting unwanted attributes...");
compressedResults.map((res) => {
  // const sizeInBytes = res.Base64Image.length * (3 / 4) - 2;
  // const sizeInKb = sizeInBytes / 1000;

  delete res.compressedFile;
  delete res.FilePath;

  let item = {
    BA_StateCode: res.BA_StateCode,
    BA_LocalID: res.BA_LocalID,
    SrNo: res.Srno,
    FileName: res.FileName,
    Base64Image: res.Base64Image,
    longitude: res.longitude,
    latitude: res.latitude,
  };
  return { ...item };
});

await pushDataToCentralPDMC(compressedResults);
